// @ts-check

// Keys are also public catalog URL values and keys in mazzi.json.
export const DECK_FAMILIES = /** @type {const} */ ({
  Latini: {
    label: 'Latini',
    decks: ['Napoletane', 'Romagnole', 'Siciliane', 'Bresciane', 'Spagnole', 'Piacentine'],
  },
  Francesi: {
    label: 'Francesi',
    decks: ['Francesi', 'Genovesi', 'Milanesi'],
  },
  Tedeschi: { label: 'Tedeschi', decks: ['Tedeschi'] },
  Speciali: { label: 'Speciali', decks: ['Speciali'] },
});

/** @typedef {keyof typeof DECK_FAMILIES} DeckFamily */
/** @typedef {(typeof DECK_FAMILIES)[DeckFamily]['decks'][number]} Deck */

export const DECK_FAMILY_IDS = /** @type {DeckFamily[]} */ (Object.keys(DECK_FAMILIES));
export const DECK_TO_FAMILY = /** @type {Record<Deck, DeckFamily>} */ (
  Object.fromEntries(
    DECK_FAMILY_IDS.flatMap((id) => DECK_FAMILIES[id].decks.map((deck) => [deck, id])),
  )
);

export const DECK_HISTORY = /** @type {const} */ ({ id: 'Storia', label: 'Storia' });

/** @param {string} id @returns {id is DeckFamily} */
export function isDeckFamily(id) {
  return Object.hasOwn(DECK_FAMILIES, id);
}

/** @param {DeckFamily | typeof DECK_HISTORY.id} id */
export function deckCoverPath(id) {
  return `/images/decks/${id.toLowerCase()}.webp`;
}
