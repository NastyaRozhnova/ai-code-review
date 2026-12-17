import { execFileSync } from 'node:child_process';

const excludedPaths = [
    ':(exclude,glob)**/*.lock',
    ':(exclude,glob)**/package-lock.json',
    ':(exclude,glob)**/dist/**',
    ':(exclude,glob)**/generated/**'
];

export function filterBinaryFiles(diff) {
    return diff
        .split(/(?=^diff --git )/m)
        .filter(file => !/^Binary files .* differ$/m.test(file))
        .join('');
}

export function getDiff(base, head) {
    const diff = execFileSync(
        'git',
        [
            'diff',
            '--no-color',
            '--no-ext-diff',
            '--no-textconv',
            `${base}...${head}`,
            '--',
            '.',
            ...excludedPaths
        ],
        {
            encoding: 'utf8',
            maxBuffer: 10 * 1024 * 1024
        }
    );

    return filterBinaryFiles(diff);
}
