import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildCommentBody,
    buildReviewComments,
    buildReviewBody,
    buildReviewPayload,
    buildFallbackPayload,
    publishReviewSafely
} from '../src/publish.js';

const comment = {
    file: 'src/auth.js',
    line: 42,
    severity: 'error',
    message: 'SQL injection',
    reason: 'userId приходит из запроса без экранирования',
    suggestion: "db.query('SELECT * FROM users WHERE id = $1', [userId]);"
};

test('Тело комментария с suggestion', () => {
    const body = buildCommentBody(comment);

    assert.ok(body.includes('**error**: SQL injection'));
    assert.ok(body.includes('userId приходит из запроса'));
    assert.ok(body.includes('```suggestion'));
    assert.ok(body.includes(comment.suggestion));
});

test('Тело комментария без suggestion', () => {
    const body = buildCommentBody({ ...comment, suggestion: null });

    assert.ok(!body.includes('```suggestion'));
    assert.ok(body.includes('**error**: SQL injection'));
});

test('Сборка массива комментариев для GitHub API', () => {
    const result = buildReviewComments([comment]);

    assert.deepEqual(result[0].path, 'src/auth.js');
    assert.deepEqual(result[0].line, 42);
    assert.deepEqual(result[0].side, 'RIGHT');
    assert.ok(result[0].body.includes('SQL injection'));
});

test('Summary по умолчанию, если он пустой', () => {
    assert.equal(
        buildReviewBody({ summary: '' }),
        'AI-ревью: замечаний нет.'
    );

    assert.equal(
        buildReviewBody({ summary: 'Найдена ошибка' }),
        'Найдена ошибка'
    );
});

test('Итоговый payload для createReview', () => {
    const payload = buildReviewPayload(
        { summary: 'Итог', comments: [comment] },
        'abc123'
    );

    assert.equal(payload.commit_id, 'abc123');
    assert.equal(payload.event, 'COMMENT');
    assert.equal(payload.body, 'Итог');
    assert.equal(payload.comments.length, 1);
    assert.equal(payload.comments[0].path, 'src/auth.js');
});

test('Payload без комментариев', () => {
    const payload = buildReviewPayload(
        { summary: 'Нет изменений для автоматического ревью.', comments: [] },
        'abc123'
    );

    assert.deepEqual(payload.comments, []);
    assert.equal(payload.body, 'Нет изменений для автоматического ревью.');
});

const review = {
    summary: 'Найдена ошибка',
    comments: [comment]
};

const context = {
    owner: 'owner',
    repo: 'repo',
    pullNumber: 1,
    commitId: 'abc123'
};

test('Fallback payload без строчных комментариев', () => {
    const payload = buildFallbackPayload(review, 'abc123');

    assert.deepEqual(payload.comments, []);
    assert.ok(payload.body.includes('Найдена ошибка'));
    assert.ok(payload.body.includes('HTTP 422'));
});

test('Успешная публикация без повторного запроса', async () => {
    let calls = 0;

    const result = await publishReviewSafely(
        context,
        review,
        async () => {
            calls++;
            return { ok: true, status: 200, body: '' };
        }
    );

    assert.equal(calls, 1);
    assert.equal(result.ok, true);
    assert.equal(result.fallback, false);
});

test('При HTTP 422 выполняется повторная отправка без комментариев', async () => {
    const requests = [];

    const result = await publishReviewSafely(
        context,
        review,
        async (ctx, payload) => {
            requests.push(payload);

            return requests.length === 1
                ? { ok: false, status: 422, body: 'Unprocessable Entity' }
                : { ok: true, status: 200, body: '' };
        }
    );

    assert.equal(requests.length, 2);
    assert.deepEqual(requests[0].comments.length, 1);
    assert.deepEqual(requests[1].comments, []);
    assert.equal(result.ok, true);
    assert.equal(result.fallback, true);
});

test('Ошибка, отличная от 422, не вызывает повторную отправку', async () => {
    let calls = 0;

    const result = await publishReviewSafely(
        context,
        review,
        async () => {
            calls++;
            return { ok: false, status: 403, body: 'Forbidden' };
        }
    );

    assert.equal(calls, 1);
    assert.equal(result.ok, false);
    assert.equal(result.status, 403);
    assert.equal(result.fallback, false);
});

test('Сетевая ошибка не приводит к падению publishReviewSafely', async () => {
    const result = await publishReviewSafely(
        context,
        review,
        async () => ({ ok: false, status: 0, body: 'fetch failed' })
    );

    assert.equal(result.ok, false);
    assert.equal(result.status, 0);
});
