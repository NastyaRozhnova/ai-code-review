import { readFileSync } from 'node:fs';
import { publishReviewSafely } from './src/publish.js';

async function main() {
    const reviewPath = process.argv[2];

    const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/');
    const pullNumber = process.env.PR_NUMBER;
    const commitId = process.env.COMMIT_SHA;
    const token = process.env.GITHUB_TOKEN;

    if (!reviewPath || !owner || !repo || !pullNumber || !commitId || !token) {
        console.error('Не заданы обязательные параметры публикации review.');
        return;
    }

    let review;

    try {
        review = JSON.parse(readFileSync(reviewPath, 'utf8'));
    } catch {
        console.error('Не удалось прочитать или разобрать review.json.');
        return;
    }

    const result = await publishReviewSafely(
        { owner, repo, pullNumber, commitId, token },
        review
    );

    if (result.ok) {
        console.log(
            result.fallback
                ? `Review опубликован без строчных комментариев после ошибки 422 (HTTP ${result.status}).`
                : `Review опубликован (HTTP ${result.status}).`
        );
    } else {
        console.error(`Не удалось опубликовать review (HTTP ${result.status}): ${result.body}`);
    }
}

main();
