#!/usr/bin/env node
/**
 * udf-editor sürüm yayını.
 *
 * Kullanım: node scripts/release.mjs <patch|minor|major>
 *
 * 1. Çalışma ağacı temiz olmalı
 * 2. lint + test + build
 * 3. package.json sürümü artırılır, CHANGELOG başlığı eklenir
 * 4. commit + tag (`v<version>`) + push
 *
 * Tag CI'da npm publish tetikler (.github/workflows/release.yml).
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bump = process.argv[2] ?? 'patch';
if (!['patch', 'minor', 'major'].includes(bump)) {
  console.error('Kullanım: node scripts/release.mjs <patch|minor|major>');
  process.exit(1);
}

const run = (command) => execSync(command, { cwd: root, stdio: 'inherit' });

const status = execSync('git status --porcelain', {
  cwd: root,
  encoding: 'utf8',
}).trim();
if (status) {
  console.error('Çalışma ağacı temiz değil. Önce commit/stash yapın.');
  process.exit(1);
}

run('npm run lint');
run('npm run test');
run('npm run build');

const packagePath = join(root, 'package.json');
const pkg = JSON.parse(readFileSync(packagePath, 'utf8'));
const [major, minor, patch] = pkg.version.split('.').map(Number);
const next = {
  major: `${major + 1}.0.0`,
  minor: `${major}.${minor + 1}.0`,
  patch: `${major}.${minor}.${patch + 1}`,
}[bump];
pkg.version = next;
writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);

const date = new Date().toISOString().slice(0, 10);
const changelogPath = join(root, 'CHANGELOG.md');
const existing = readFileSync(changelogPath, 'utf8');
const header = `## ${next} (${date})\n\n- Sürüm ${next}\n\n`;
writeFileSync(changelogPath, header + existing);

run('git add package.json CHANGELOG.md');
run(`git commit -m "chore(release): v${next}"`);
run(`git tag v${next}`);
run('git push');
run('git push --tags');

console.log(`\n✅ v${next} etiketlendi. CI npm publish edecek.`);
