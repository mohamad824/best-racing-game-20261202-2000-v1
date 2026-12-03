import { mkdir, readdir, copyFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const rootDir = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ? process.env.MAKEFUN_OUTPUT_DIR : '/output';

async function copyTreeSorted(srcDir: string, dstDir: string): Promise<void> {
  await mkdir(dstDir, { recursive: true });
  const entries = await readdir(srcDir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const srcPath = join(srcDir, entry.name);
    const dstPath = join(dstDir, entry.name);
    if (entry.isDirectory()) {
      await copyTreeSorted(srcPath, dstPath);
    } else if (entry.isFile()) {
      await mkdir(dirname(dstPath), { recursive: true });
      await copyFile(srcPath, dstPath);
    }
  }
}

await mkdir(outDir, { recursive: true });
const gameSrc = join(rootDir, 'game');
const shotsSrc = join(rootDir, 'screenshots');
if (existsSync(gameSrc)) {
  await copyTreeSorted(gameSrc, join(outDir, 'game'));
}
if (existsSync(shotsSrc)) {
  await copyTreeSorted(shotsSrc, join(outDir, 'screenshots'));
}
const dossier = await buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
if (dossier instanceof Uint8Array) {
  await writeFile(join(outDir, 'dossier.json'), dossier);
} else if (typeof dossier === 'string') {
  await writeFile(join(outDir, 'dossier.json'), dossier, 'utf8');
} else {
  await writeFile(join(outDir, 'dossier.json'), JSON.stringify(dossier, null, 2) + '\n', 'utf8');
}
