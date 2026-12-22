import { DECK_FAMILY_IDS } from '@/lib/decks.mjs';
import { complexityDots } from '@/lib/format';
import { normalizeSearchText } from '@/lib/search';
import type { Complexity, DeckFamily, GameCategory } from '@/types';

export const CATEGORIES: GameCategory[] = [
  'Pesca',
  'Prese',
  'Rummy',
  'Banco',
  'Solitario',
  'Party',
];

// The values are public query IDs. Labels can change independently.
export const PLAYER_BUCKETS = [
  { label: 'Solitario', value: '1', min: 1 },
  { label: '2', value: '2', min: 2 },
  { label: '3', value: '3', min: 3 },
  { label: '4', value: '4', min: 4 },
  { label: '5+', value: '5-plus', min: 5, max: Infinity, srLabel: '5 o più giocatori' },
];
export const DURATION_BUCKETS = [
  { label: 'Fino a 15 min', value: 'up-to-15', test: (m: number) => m <= 15 },
  { label: '16–30 min', value: '16-30', test: (m: number) => m > 15 && m <= 30 },
  { label: '31–60 min', value: '31-60', test: (m: number) => m > 30 && m <= 60 },
  { label: 'Oltre 60 min', value: 'over-60', test: (m: number) => m > 60 },
];
export const COMPLEXITY: { label: string; value: Complexity; srLabel: string }[] = [1, 2, 3].map(
  (c) => ({
    label: complexityDots(c),
    value: c as Complexity,
    srLabel: `${c} su 3`,
  }),
);

export interface CatalogFilters {
  query: string;
  decks: DeckFamily[];
  playerBucket: string | null;
  durationBucket: string | null;
  complexity: number | null;
  category: GameCategory | null;
}

export const emptyFilters: CatalogFilters = {
  query: '',
  decks: [],
  playerBucket: null,
  durationBucket: null,
  complexity: null,
  category: null,
};

export function readFilters(params: URLSearchParams): CatalogFilters {
  const decks = params.getAll('mazzo');
  return {
    query: params.get('q') ?? '',
    decks: DECK_FAMILY_IDS.filter((deck) => decks.includes(deck)),
    playerBucket:
      PLAYER_BUCKETS.find(({ value }) => value === params.get('giocatori'))?.value ?? null,
    durationBucket:
      DURATION_BUCKETS.find(({ value }) => value === params.get('durata'))?.value ?? null,
    complexity:
      COMPLEXITY.find(({ value }) => String(value) === params.get('difficolta'))?.value ?? null,
    category: CATEGORIES.find((category) => category === params.get('tipo')) ?? null,
  };
}

export function catalogHref(filters: CatalogFilters): string {
  const params = new URLSearchParams();
  if (normalizeSearchText(filters.query)) params.set('q', filters.query);
  for (const deck of DECK_FAMILY_IDS) {
    if (filters.decks.includes(deck)) params.append('mazzo', deck);
  }
  if (filters.playerBucket) params.set('giocatori', filters.playerBucket);
  if (filters.durationBucket) params.set('durata', filters.durationBucket);
  if (filters.complexity !== null) params.set('difficolta', String(filters.complexity));
  if (filters.category) params.set('tipo', filters.category);
  const query = params.toString();
  return query ? `/?${query}` : '/';
}
