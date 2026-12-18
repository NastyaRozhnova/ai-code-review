import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildCommentBody,
    buildReviewComments,
    buildReviewBody,
    buildReviewPayload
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
