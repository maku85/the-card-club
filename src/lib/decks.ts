import type { Deck } from '@/types';

export const DECK_TO_TAB: Record<Deck, 'Latini' | 'Francesi' | 'Tedeschi' | 'Speciali'> = {
  Napoletane: 'Latini',
  Romagnole: 'Latini',
  Siciliane: 'Latini',
  Bresciane: 'Latini',
  Spagnole: 'Latini',
  Piacentine: 'Latini',
  Francesi: 'Francesi',
  Genovesi: 'Francesi',
  Milanesi: 'Francesi',
  Tedeschi: 'Tedeschi',
  Speciali: 'Speciali',
};
