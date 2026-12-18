import { createReview } from './github.js';

const FENCE = '```';

export function buildCommentBody(comment) {
    const header = `**${comment.severity}**: ${comment.message}`;
    const reason = comment.reason ? `\n\n${comment.reason}` : '';
    const suggestion = comment.suggestion
        ? `\n\n${FENCE}suggestion\n${comment.suggestion}\n${FENCE}`
        : '';

    return header + reason + suggestion;
}

export function buildReviewComments(comments) {
    return comments.map(comment => ({
        path: comment.file,
        line: comment.line,
        side: 'RIGHT',
        body: buildCommentBody(comment)
    }));
}

export function buildReviewBody(review) {
    return review.summary || 'AI-ревью: замечаний нет.';
}

export function buildReviewPayload(review, commitId) {
    return {
        commit_id: commitId,
        event: 'COMMENT',
        body: buildReviewBody(review),
        comments: buildReviewComments(review.comments)
    };
}

export function buildFallbackPayload(review, commitId) {
    return {
        commit_id: commitId,
        event: 'COMMENT',
        body: buildReviewBody(review) +
            '\n\nСтрочные комментарии не опубликованы: GitHub отклонил часть из них (HTTP 422).',
        comments: []
    };
}

export async function publishReviewSafely(
    context,
    review,
    request = createReview
) {
    const payload = buildReviewPayload(review, context.commitId);
    const result = await request(context, payload);

    if (result.ok || result.status !== 422) {
        return { ...result, fallback: false };
    }

    const fallbackPayload = buildFallbackPayload(review, context.commitId);
    const fallbackResult = await request(context, fallbackPayload);

    return { ...fallbackResult, fallback: true };
}
