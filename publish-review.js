import { readFileSync } from 'node:fs';
import { buildReviewPayload } from './src/publish.js';
import { createReview } from './src/github.js';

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

    const review = JSON.parse(readFileSync(reviewPath, 'utf8'));
    const payload = buildReviewPayload(review, commitId);

    const result = await createReview(
        { owner, repo, pullNumber, token },
        payload
    );

    if (result.ok) {
        console.log(`Review опубликован (HTTP ${result.status}).`);
    } else {
        console.error(`Не удалось опубликовать review (HTTP ${result.status}): ${result.body}`);
    }
}

main();
