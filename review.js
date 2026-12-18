import { readFileSync } from 'node:fs';
import { runReview } from './src/review.js';

async function main() {
    const diffPath = process.argv[2];

    if (!diffPath) {
        return {
            summary: 'AI-ревью пропущено: не указан файл diff.',
            comments: []
        };
    }

    try {
        const diff = readFileSync(diffPath, 'utf8');

        return await runReview(diff);
    } catch {
        return {
            summary: 'AI-ревью пропущено: ошибка обработки файла diff.',
            comments: []
        };
    }
}

const result = await main();

process.stdout.write(
    JSON.stringify(result, null, 2) + '\n'
);
