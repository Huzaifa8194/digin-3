// Runs on Vercel after `npm run build` (see vercel.json).
//
// Vercel needs a static output folder, but every request must reach Django
// (api/index.py) so each page gets the site's security headers. So the static
// folder holds one empty placeholder and nothing else; the built site in dist/
// is bundled into the Django function and served by it.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('dist/ is missing: the site build did not run.');
  process.exit(1);
}
for (const secret of ['backend/.env', 'backend/db.sqlite3', 'backend/FIRST-ADMIN-PASSWORD.txt']) {
  if (existsSync(join(root, secret))) {
    console.error(`Refusing to deploy: ${secret} must never be uploaded to Vercel.`);
    process.exit(1);
  }
}
const out = join(root, 'vercel-static');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, '.keep'), '');
console.log('vercel-static/ ready (placeholder only; Django serves the site).');
