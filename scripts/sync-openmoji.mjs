/**
 * Sync OpenMoji color SVGs + search manifest into the repo.
 * Author: Mike
 *
 * Usage: node scripts/sync-openmoji.mjs
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = '17.0.0';
const OUT_SVG_DIR = join(ROOT, 'public/icons/openmoji/color');
const OUT_MANIFEST = join(ROOT, 'src/data/openmojiIcons.json');

const workDir = mkdtempSync(join(tmpdir(), 'openmoji-sync-'));

try {
  console.log(`Downloading openmoji@${VERSION}…`);
  execFileSync('npm', ['pack', `openmoji@${VERSION}`, '--silent'], {
    cwd: workDir,
    stdio: 'inherit',
  });

  const tarball = join(workDir, `openmoji-${VERSION}.tgz`);
  execFileSync('tar', ['-xzf', tarball], { cwd: workDir, stdio: 'inherit' });

  const pkgRoot = join(workDir, 'package');
  const openmoji = JSON.parse(readFileSync(join(pkgRoot, 'data/openmoji.json'), 'utf8'));
  const svgSrcDir = join(pkgRoot, 'color/svg');

  mkdirSync(OUT_SVG_DIR, { recursive: true });

  const icons = [];
  let copied = 0;

  for (const entry of openmoji) {
    const hexcode = entry.hexcode;
    if (!hexcode) continue;

    const src = join(svgSrcDir, `${hexcode}.svg`);
    const dest = join(OUT_SVG_DIR, `${hexcode}.svg`);
    try {
      copyFileSync(src, dest);
      copied += 1;
    } catch {
      console.warn(`Missing SVG for ${hexcode}, skipped`);
      continue;
    }

    const tags = String(entry.tags ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    const openmojiTags = String(entry.openmoji_tags ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);

    icons.push({
      hexcode,
      annotation: entry.annotation || hexcode,
      tags: [...new Set([...tags, ...openmojiTags])],
      emoji: entry.emoji || '',
    });
  }

  const manifest = {
    library: 'openmoji',
    style: 'color',
    version: VERSION,
    basePath: '/icons/openmoji/color',
    icons,
  };

  writeFileSync(OUT_MANIFEST, `${JSON.stringify(manifest)}\n`);
  console.log(`Copied ${copied} SVGs → ${OUT_SVG_DIR}`);
  console.log(`Wrote manifest (${icons.length} icons) → ${OUT_MANIFEST}`);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
