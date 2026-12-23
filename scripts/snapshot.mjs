// Saves a copy of the league's sheet next to the site (data/league.json), so a first visit can show the results
// at once instead of waiting for Google. The page still reads the sheet itself and replaces the copy.
// Run by .github/workflows/snapshot.yml every hour and by scripts/release.py on every publish.
//
//   node scripts/snapshot.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { fetchTexts } from '../js/data.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'data', 'league.json');
const { sheetId } = JSON.parse(readFileSync(path.join(root, 'config.json'), 'utf8'));

let entry;
for (let attempt = 1; !entry; attempt++) {
  // fetchTexts also builds every table from the data, so a broken sheet never replaces a good copy.
  try { ({ entry } = await fetchTexts(sheetId)); } catch (e) {
    if (attempt === 3) { console.error(`Nie udało się pobrać arkusza: ${e.message}`); process.exit(1); }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

let old = null;
try { old = JSON.parse(readFileSync(out, 'utf8')); } catch { /* no copy yet */ }
if (old && JSON.stringify(old.texts) === JSON.stringify(entry.texts)) console.log('Kopia danych jest aktualna.');
else {
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(entry)}\n`);
  console.log('Zapisano nową kopię danych: data/league.json');
}
