import { DECK_FAMILY_IDS, DECK_HISTORY, deckCoverPath } from './decks.mjs';

export const EXPORT_REVISION_PREFIX = 'export-content-pending-';

export function exportPrecacheFiles(games) {
  const rules = games.flatMap(({ id }) => [
    [`/regole/${id}`, `regole/${id}.html`],
    [`/regole/${id}.txt`, `regole/${id}.txt`],
  ]);
  const covers = [...DECK_FAMILY_IDS, DECK_HISTORY.id].map((id) => {
    const url = deckCoverPath(id);
    return [url, url.slice(1)];
  });
  return new Map([['/', 'index.html'], ['/index.txt', 'index.txt'], ...rules, ...covers]);
}
