import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { EXPORT_REVISION_PREFIX, exportPrecacheFiles } from '../src/lib/export-precache.mjs';
import { validateData } from '../src/lib/validate-data.mjs';

const output = new URL('../out/', import.meta.url);
const worker = new URL('sw.js', output);
const remainingFiles = exportPrecacheFiles(validateData());
const entries = new RegExp(`\\{url:"([^"]+)",revision:"${EXPORT_REVISION_PREFIX}[0-9]+"\\}`, 'g');

const revisedWorker = readFileSync(worker, 'utf8').replace(entries, (_, url) => {
  const file = remainingFiles.get(url);
  if (!file) throw new Error(`Voce inattesa o duplicata nella cache dell’export: ${url}`);

  // Hash the rendered bytes, including build IDs and references to generated assets.
  const revision = createHash('sha256')
    .update(readFileSync(new URL(file, output)))
    .digest('hex');
  remainingFiles.delete(url);
  return `{url:${JSON.stringify(url)},revision:"${revision}"}`;
});

if (remainingFiles.size || revisedWorker.includes(EXPORT_REVISION_PREFIX)) {
  throw new Error(
    `Manifest della cache incompleto. Voci mancanti: ${[...remainingFiles.keys()].join(', ')}`,
  );
}

writeFileSync(worker, revisedWorker);
console.log('Revisioni della cache calcolate sui file di out/.');
