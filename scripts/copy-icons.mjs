// Copies node/credential icons next to the compiled files (replaces the gulp step).
import { cpSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const src = join(dir, name);
    if (statSync(src).isDirectory()) walk(src);
    else if (/\.(svg|png)$/i.test(name)) cpSync(src, join('dist', src));
  }
}

for (const root of ['nodes', 'credentials']) walk(root);
console.log('icons copied');
