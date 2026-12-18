import test from 'node:test';
import assert from 'node:assert/strict';

import { parseDiff } from '../src/diff.js';
import { validateReview } from '../src/validator.js';
import {
    buildPrompt,
    reviewSafely,
    runReview
} from '../src/review.js';

const sampleDiff = `diff --git a/users.js b/users.js
--- /dev/null
+++ b/users.js
@@ -0,0 +1,5 @@
+function getUserName(user) {
+    console.log("Debug");
+    return user.name;
+}
+getUserName(null);
`;

const files = parseDiff(sampleDiff);

const validComment = {
    file: 'users.js',
    line: 3,
    severity: 'error',
    message: 'Отсутствует проверка null',
    reason: 'user может быть null',
    suggestion: 'return user?.name;'
};

function makeResponse(comments = [validComment]) {
    return JSON.stringify({
        summary: 'Результат ревью',
        comments
    });
}

test('Формирование промпта с номерами строк', () => {
    const prompt = buildPrompt(files);

    assert.ok(prompt.includes('File: users.js'));
    assert.ok(prompt.includes('3 +'));
    assert.ok(prompt.includes('return user.name;'));
});

test('Валидация корректного ответа и отступов suggestion', () => {
    const result = validateReview(
        makeResponse(),
        files
    );

    assert.equal(result.comments.length, 1);
    assert.equal(result.comments[0].line, 3);

    assert.equal(
        result.comments[0].suggestion,
        '    return user?.name;'
    );
});

test('Перенос замечаний вне diff в summary', () => {
    const response = makeResponse([
        validComment,
        {
            ...validComment,
            line: 99
        },
        {
            ...validComment,
            file: 'unknown.js'
        }
    ]);

    const result = validateReview(response, files);

    assert.equal(result.comments.length, 1);
    assert.ok(result.summary.includes('users.js:99'));
    assert.ok(result.summary.includes('unknown.js'));
});

test('Удаление некорректных suggestions', () => {
    const result = validateReview(
        makeResponse([
            {
                ...validComment,
                suggestion: null
            },
            {
                ...validComment,
                line: 2,
                suggestion: '```javascript'
            },
            {
                ...validComment,
                line: 5,
                suggestion: 'first();\nsecond();'
            }
        ]),
        files
    );

    assert.equal(result.comments.length, 3);

    for (const comment of result.comments) {
        assert.ok(!('suggestion' in comment));
    }
});

test('Удаление точных дубликатов замечаний', () => {
    const result = validateReview(
        makeResponse([
            validComment,
            validComment
        ]),
        files
    );

    assert.equal(result.comments.length, 1);
});

test('Сортировка и ограничение количества замечаний', () => {
    const comments = Array.from(
        { length: 15 },
        (_, index) => ({
            ...validComment,
            message: `Замечание ${index}`,
            severity: index < 5
                ? 'info'
                : index < 10
                    ? 'warning'
                    : 'error'
        })
    );

    const result = validateReview(
        makeResponse(comments),
        files
    );

    assert.equal(result.comments.length, 10);
    assert.equal(result.comments[0].severity, 'error');
    assert.equal(result.comments[9].severity, 'warning');
});

test('Fallback при невалидном JSON', async () => {
    const result = await reviewSafely(
        sampleDiff,
        async () => 'Это не JSON'
    );

    assert.ok(result.summary.includes('невалидный JSON'));
    assert.deepEqual(result.comments, []);
});

test('Fallback при некорректной структуре', async () => {
    const result = await reviewSafely(
        sampleDiff,
        async () => '{"result": "test"}'
    );

    assert.ok(result.summary.includes(
        'не соответствует требуемой структуре'
    ));

    assert.deepEqual(result.comments, []);
});

test('Fallback при timeout', async () => {
    const result = await reviewSafely(
        sampleDiff,
        async () => {
            throw new DOMException(
                'Timeout',
                'TimeoutError'
            );
        }
    );

    assert.ok(result.summary.includes(
        'Превышено время ожидания'
    ));

    assert.deepEqual(result.comments, []);
});

test('Fallback при превышении лимита API', async () => {
    const result = await reviewSafely(
        sampleDiff,
        async () => {
            throw new Error('Ошибка API: 429');
        }
    );

    assert.ok(result.summary.includes(
        'Превышен лимит запросов'
    ));

    assert.deepEqual(result.comments, []);
});

test('Fallback при отсутствии API-ключа', async () => {
    const result = await reviewSafely(
        sampleDiff,
        async () => {
            throw new Error('API-ключ не задан');
        }
    );

    assert.ok(result.summary.includes(
        'Не задан API-ключ'
    ));

    assert.deepEqual(result.comments, []);
});

test('Успешное выполнение полного ревью', async () => {
    let calls = 0;

    const result = await runReview(
        sampleDiff,
        async () => {
            calls++;
            return makeResponse();
        }
    );

    assert.equal(calls, 1);
    assert.equal(result.comments.length, 1);
    assert.equal(result.comments[0].line, 3);
});

test('Пропуск пустого diff без вызова модели', async () => {
    let calls = 0;

    const result = await runReview('', async () => {
        calls++;
        return makeResponse();
    });

    assert.equal(calls, 0);
    assert.deepEqual(result.comments, []);
    assert.ok(result.summary.includes('Нет изменений'));
});

test('Пропуск большого diff без вызова модели', async () => {
    let calls = 0;

    const result = await runReview(
        '+test\n'.repeat(600),
        async () => {
            calls++;
            return makeResponse();
        }
    );

    assert.equal(calls, 0);
    assert.deepEqual(result.comments, []);
    assert.ok(result.summary.includes('слишком большой'));
});

test('Пропуск полностью удалённого файла', async () => {
    const diff = `diff --git a/old.js b/old.js
--- a/old.js
+++ /dev/null
@@ -1 +0,0 @@
-const value = 10;
`;

    let calls = 0;

    const result = await runReview(diff, async () => {
        calls++;
        return makeResponse();
    });

    assert.equal(calls, 0);
    assert.deepEqual(result.comments, []);
    assert.ok(result.summary.includes('Нет строк'));
});
