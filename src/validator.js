const SEVERITIES = ['error', 'warning', 'info'];
const MAX_COMMENTS = 10;

export function validateReview(rawResponse, files) {
    const review = JSON.parse(rawResponse);

    if (
        !review ||
        typeof review.summary !== 'string' ||
        !Array.isArray(review.comments)
    ) {
        throw new Error('Некорректная структура ответа модели');
    }

    const validLines = new Map(
        files.map(file => [
            file.file,
            new Set(
                file.lines
                    .filter(item => item.line !== null)
                    .map(item => item.line)
            )
        ])
    );

    const comments = [];
    const fallbackComments = [];
    const seen = new Set();

    for (const comment of review.comments) {
        if (
            !comment ||
            typeof comment.file !== 'string' ||
            !SEVERITIES.includes(comment.severity) ||
            typeof comment.message !== 'string' ||
            typeof comment.reason !== 'string'
        ) {
            throw new Error('Некорректная структура комментария');
        }

        const key = JSON.stringify([
            comment.file,
            comment.line,
            comment.message
        ]);

        if (seen.has(key)) {
            continue;
        }

        seen.add(key);

        const isValidLine =
            Number.isInteger(comment.line) &&
            comment.line > 0 &&
            validLines.get(comment.file)?.has(comment.line);

        if (!isValidLine) {
            fallbackComments.push(
                `- ${comment.file}:${comment.line} — ` +
                `[${comment.severity}] ${comment.message}. ` +
                comment.reason
            );
            continue;
        }

        const validatedComment = {
            file: comment.file,
            line: comment.line,
            severity: comment.severity,
            message: comment.message,
            reason: comment.reason
        };

        if (
            typeof comment.suggestion === 'string' &&
            comment.suggestion.trim() &&
            !comment.suggestion.includes('```') &&
            !/[\r\n]/.test(comment.suggestion)
        ) {
            const sourceLine = files
                .find(file => file.file === comment.file)
                .lines.find(item => item.line === comment.line);

            const indent = sourceLine.content.match(/^[ \t]*/)[0];

            validatedComment.suggestion =
                indent + comment.suggestion.trimStart();
        }

        comments.push(validatedComment);
    }

    comments.sort(
        (a, b) =>
            SEVERITIES.indexOf(a.severity) -
            SEVERITIES.indexOf(b.severity)
    );

    let summary = review.summary;

    if (fallbackComments.length > 0) {
        summary +=
            '\n\nЗамечания без корректной привязки к строкам:\n' +
            fallbackComments.join('\n');
    }

    return {
        summary,
        comments: comments.slice(0, MAX_COMMENTS)
    };
}
