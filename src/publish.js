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
