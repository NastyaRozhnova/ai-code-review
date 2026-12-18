import { execFileSync } from 'node:child_process';

const MAX_DIFF_LINES = 500;
const MAX_DIFF_BYTES = 40000;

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

export function parseDiff(diff) {
    const files = [];
    let currentFile = null;
    let lineNumber = 0;
    let inHunk = false;

    for (const line of diff.split('\n')) {
        if (line.startsWith('diff --git ')) {
            currentFile = null;
            inHunk = false;
            continue;
        }

        if (!inHunk && line.startsWith('+++ ')) {
            let path = line.slice(4).replace(/\t$/, '');

            if (path === '/dev/null') {
                continue;
            }

            if (path.startsWith('"')) {
                path = path.slice(1, -1).replace(
                    /(?:\\[0-7]{3})+|\\["\\abfnrtv]/g,
                    value => {
                        if (/^\\[0-7]/.test(value)) {
                            return Buffer.from(
                                value.match(/[0-7]{3}/g)
                                    .map(n => parseInt(n, 8))
                            ).toString('utf8');
                        }

                        const escapes = {
                            a: '\x07',
                            b: '\b',
                            f: '\f',
                            n: '\n',
                            r: '\r',
                            t: '\t',
                            v: '\v'
                        };

                        return escapes[value[1]] ?? value[1];
                    }
                );
            }

            if (!path.startsWith('b/')) {
                continue;
            }

            currentFile = {
                file: path.slice(2),
                lines: []
            };

            files.push(currentFile);
            continue;
        }

        if (!currentFile) {
            continue;
        }

        const hunk = line.match(
            /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/
        );

        if (hunk) {
            lineNumber = Number(hunk[1]);
            inHunk = true;
            continue;
        }

        if (!inHunk) {
            continue;
        }

        if (line.startsWith('+')) {
            currentFile.lines.push({
                type: 'added',
                line: lineNumber++,
                content: line.slice(1)
            });
        } else if (line.startsWith(' ')) {
            currentFile.lines.push({
                type: 'context',
                line: lineNumber++,
                content: line.slice(1)
            });
        } else if (line.startsWith('-')) {
            currentFile.lines.push({
                type: 'deleted',
                line: null,
                content: line.slice(1)
            });
        }
    }

    return files;
}

export function formatDiff(files) {
    return files.map(file => {
        const lines = file.lines.map(item => {
            const prefix = {
                added: '+',
                context: ' ',
                deleted: '-'
            }[item.type];

            return `${item.line ?? '-'} ${prefix} ${item.content}`;
        });

        return `File: ${file.file}\n${lines.join('\n')}`;
    }).join('\n\n');
}

export function getSizeLimitReview(diff) {
    const lineCount = diff === ''
        ? 0
        : diff.replace(/\n$/, '').split('\n').length;

    const byteCount = Buffer.byteLength(diff, 'utf8');

    if (
        lineCount > MAX_DIFF_LINES ||
        byteCount > MAX_DIFF_BYTES
    ) {
        return {
            summary: `PR слишком большой для автоматического ревью (${lineCount} строк, ${byteCount} байт), review пропущен.`,
            comments: []
        };
    }

    return null;
}
