// Dawn Courier: Ring Run — hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file to /output and writes
// /output/dossier.json with the vendored make.fun library, so the judge
// reads the screenshots and a source outline of the flight game.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Revision: validate the hand-in before writing — the game entry page must
// exist and screenshots/ must hold 3-4 images inside the size cap — and
// report a one-line summary (or every problem found) instead of failing
// silently inside the dossier builder.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const SCREENSHOT_MAX_BYTES = 262144;
const DOSSIER_LIMIT_BYTES = 1572864; // 1.5 MiB gate cap

function handInProblems(): string[] {
  const problems: string[] = [];
  if (!existsSync(join(here, 'game', 'index.html'))) {
    problems.push('game/index.html is missing');
  }
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name)).sort()
    : [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} images, the gate wants 3 or 4`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > SCREENSHOT_MAX_BYTES) {
      problems.push(`screenshots/${name} is ${bytes} bytes, over the ${SCREENSHOT_MAX_BYTES} cap`);
    }
  }
  return problems;
}

const problems = handInProblems();
if (problems.length > 0) {
  for (const problem of problems) console.error(`main.ts: ${problem}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  try {
    const dossier = buildDossier(out, {
      text_max_bytes: 163840,
      screenshots: { max: 4, max_bytes: SCREENSHOT_MAX_BYTES },
      game_max_files: 993,
      game_max_bytes: 50331648,
      game_path_max_bytes: 1000,
    });
    if (dossier.byteLength > DOSSIER_LIMIT_BYTES) {
      console.error(`main.ts: dossier is ${dossier.byteLength} bytes, over the 1.5 MiB cap`);
      process.exitCode = 1;
    } else {
      writeFileSync(join(out, 'dossier.json'), dossier);
      console.log(`Dawn Courier dossier written (${dossier.byteLength} bytes)`);
    }
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier written: ${err.message}`);
    process.exitCode = 1;
  }
}
