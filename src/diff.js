import { execFileSync } from 'node:child_process';

export function getDiff(base, head) {
    return execFileSync(
        'git',
        ['diff', '--no-color', '--no-ext-diff', `${base}...${head}`, '--'],
        {
            encoding: 'utf8',
            maxBuffer: 10 * 1024 * 1024
        }
    );
}
