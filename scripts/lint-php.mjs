// Syntax-checks every PHP file in the repo with `php -l` (the bridge and, later, the WordPress theme).
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const roots = ['packages/bridge-php', 'wordpress'];
const skip = new Set(['node_modules', 'vendor', '.git']);

function phpFiles(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    if (skip.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return phpFiles(path);
    return path.endsWith('.php') ? [path] : [];
  });
}

const files = roots.flatMap(phpFiles);
let failed = 0;
for (const file of files) {
  try {
    execFileSync('php', ['-l', file], { stdio: 'pipe' });
  } catch (error) {
    failed += 1;
    if (error.code === 'ENOENT') {
      console.error('php is not installed; it is required for lint:php');
      process.exit(1);
    }
    console.error(String(error.stdout || error.stderr || error.message).trim());
  }
}
console.log(`php -l: ${files.length - failed}/${files.length} files OK`);
process.exit(failed ? 1 : 0);
