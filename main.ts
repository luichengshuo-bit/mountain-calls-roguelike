import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

console.log(`[main.ts] Preparing output directory: ${outputDir}`);
mkdirSync(outputDir, { recursive: true });

console.log('[main.ts] Copying game/ and screenshots/...');
cpSync(join(__dirname, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(__dirname, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

const caps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000
};

console.log('[main.ts] Building dossier.json...');
// buildDossier returns Uint8Array (bytes), written directly without JSON.stringify
const dossierBytes = buildDossier(outputDir, caps);
writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);

console.log('[main.ts] Hand-in bundle successfully prepared at', outputDir);
