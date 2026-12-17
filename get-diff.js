import { getDiff } from './src/diff.js';

const [base, head] = process.argv.slice(2);

if (!base || !head) {
    console.error('Укажите base и head');
    process.exit(1);
}

try {
    const diff = getDiff(base, head);
    process.stdout.write(diff);
} catch (error) {
    console.error('Ошибка получения diff:', error.message);
    process.exitCode = 1;
}
