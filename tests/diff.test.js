import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    mkdtempSync,
    mkdirSync,
    writeFileSync,
    rmSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    filterBinaryFiles,
    parseDiff,
    formatDiff,
    getSizeLimitReview
} from '../src/diff.js';

const sampleDiff = `diff --git a/math.js b/math.js
--- a/math.js
+++ b/math.js
@@ -10,3 +12,4 @@
 function sum(a, b) {
-    return a - b;
+    const result = a + b;
+    return result;
 }
`;

test('Фильтрация бинарных файлов', () => {
    const diff = `diff --git a/app.js b/app.js
+console.log("Hello");
diff --git a/photo.png b/photo.png
Binary files a/photo.png and b/photo.png differ
`;

    const result = filterBinaryFiles(diff);

    assert.ok(result.includes('app.js'));
    assert.ok(!result.includes('photo.png'));
});

test('Корректное определение имени файла', () => {
    const files = parseDiff(sampleDiff);

    assert.equal(files.length, 1);
    assert.equal(files[0].file, 'math.js');
});

test('Нумерация добавленных и контекстных строк', () => {
    const files = parseDiff(sampleDiff);

    const numbers = files[0].lines.map(
        item => item.line
    );

    assert.deepEqual(numbers, [
        12, null, 13, 14, 15
    ]);
});

test('Форматирование diff для модели', () => {
    const result = formatDiff(
        parseDiff(sampleDiff)
    );

    assert.ok(result.includes('File: math.js'));
    assert.ok(result.includes(
        '13 +     const result = a + b;'
    ));
});

test('Обработка пустого diff', () => {
    assert.deepEqual(parseDiff(''), []);
    assert.equal(formatDiff([]), '');
    assert.equal(getSizeLimitReview(''), null);
});

test('Обработка нескольких блоков изменений', () => {
    const diff = `diff --git a/app.js b/app.js
--- a/app.js
+++ b/app.js
@@ -1 +1 @@
-oldValue();
+newValue();
@@ -20 +20 @@
-oldFunction();
+newFunction();
`;

    const files = parseDiff(diff);

    const numbers = files[0].lines
        .filter(item => item.type === 'added')
        .map(item => item.line);

    assert.deepEqual(numbers, [1, 20]);
});

test('Полностью удалённый файл', () => {
    const diff = `diff --git a/old.js b/old.js
deleted file mode 100644
--- a/old.js
+++ /dev/null
@@ -1 +0,0 @@
-const value = 10;
`;

    assert.deepEqual(parseDiff(diff), []);
});

test('Diff допустимого размера', () => {
    const diff = '+test\n'.repeat(100);

    assert.equal(getSizeLimitReview(diff), null);
});

test('Превышение лимита строк', () => {
    const diff = '+test\n'.repeat(600);
    const result = getSizeLimitReview(diff);

    assert.ok(result.summary.includes(
        'review пропущен'
    ));
    assert.deepEqual(result.comments, []);
});

test('Граничные значения количества строк', () => {
    assert.equal(
        getSizeLimitReview('+test\n'.repeat(500)),
        null
    );

    assert.ok(
        getSizeLimitReview('+test\n'.repeat(501))
    );
});

test('Превышение лимита размера в байтах', () => {
    const diff = '+' + 'a'.repeat(41000);

    assert.ok(getSizeLimitReview(diff));
});

test('Граничные значения размера в байтах', () => {
    assert.equal(
        getSizeLimitReview('a'.repeat(40000)),
        null
    );

    assert.ok(
        getSizeLimitReview('a'.repeat(40001))
    );
});

test('Three-dot diff и исключение ненужных файлов', () => {
    const directory = mkdtempSync(
        join(tmpdir(), 'ai-review-test-')
    );

    const git = (...args) => execFileSync(
        'git',
        args,
        {
            cwd: directory,
            encoding: 'utf8',
            stdio: 'pipe'
        }
    );

    try {
        git('init', '-b', 'main');
        git('config', 'user.name', 'Test User');
        git('config', 'user.email', 'test@example.com');

        writeFileSync(
            join(directory, 'README.md'),
            '# Test'
        );

        git('add', '.');
        git('commit', '-m', 'Initial commit');
        git('checkout', '-b', 'feature/test');

        mkdirSync(join(directory, 'dist'));
        mkdirSync(join(directory, 'generated'));

        writeFileSync(
            join(directory, 'first.js'),
            'const first = 1;\n'
        );

        writeFileSync(
            join(directory, 'yarn.lock'),
            'lock file'
        );

        writeFileSync(
            join(directory, 'package-lock.json'),
            '{}'
        );

        writeFileSync(
            join(directory, 'dist', 'bundle.js'),
            'bundle'
        );

        writeFileSync(
            join(directory, 'generated', 'code.js'),
            'generated code'
        );

        writeFileSync(
            join(directory, 'photo.png'),
            Buffer.from([0, 1, 2, 3])
        );

        git('add', '-f', '.');
        git('commit', '-m', 'First changes');

        writeFileSync(
            join(directory, 'second.js'),
            'const second = 2;\n'
        );

        git('add', 'second.js');
        git('commit', '-m', 'Second changes');

        git('checkout', 'main');

        writeFileSync(
            join(directory, 'main-only.js'),
            'const mainOnly = true;\n'
        );

        git('add', 'main-only.js');
        git('commit', '-m', 'Main changes');

        const script = fileURLToPath(
            new URL('../get-diff.js', import.meta.url)
        );

        const diff = execFileSync(
            process.execPath,
            [script, 'main', 'feature/test'],
            {
                cwd: directory,
                encoding: 'utf8'
            }
        );

        assert.ok(diff.includes('first.js'));
        assert.ok(diff.includes('second.js'));

        assert.ok(!diff.includes('main-only.js'));
        assert.ok(!diff.includes('yarn.lock'));
        assert.ok(!diff.includes('package-lock.json'));
        assert.ok(!diff.includes('dist/bundle.js'));
        assert.ok(!diff.includes('generated/code.js'));
        assert.ok(!diff.includes('photo.png'));

    } finally {
        rmSync(directory, {
            recursive: true,
            force: true
        });
    }
});
