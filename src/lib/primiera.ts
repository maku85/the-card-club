export const PRIMIERA_SUITS = ['Denari', 'Coppe', 'Spade', 'Bastoni'] as const;

export const PRIMIERA_CARDS = [
  { rank: '7', label: '7', value: 21 },
  { rank: '6', label: '6', value: 18 },
  { rank: 'asso', label: 'Asso', value: 16 },
  { rank: '5', label: '5', value: 15 },
  { rank: '4', label: '4', value: 14 },
  { rank: '3', label: '3', value: 13 },
  { rank: '2', label: '2', value: 12 },
  { rank: 'fante', label: 'Fante', value: 10 },
  { rank: 'cavallo', label: 'Cavallo o Regina', value: 10 },
  { rank: 're', label: 'Re', value: 10 },
] as const;

export type PrimieraVariant = 'scopa' | 'scopone';
type Rank = (typeof PRIMIERA_CARDS)[number]['rank'];
export type PrimieraSelection = Rank | 'assente' | '';

export function calculatePrimiera(variant: PrimieraVariant, selections: PrimieraSelection[][]) {
  const rows = selections.map((row) => {
    const values = row.flatMap((rank) => {
      const card = PRIMIERA_CARDS.find((entry) => entry.rank === rank);
      return card ? [card.value] : [];
    });
    return { values, total: values.reduce((total, value) => total + value, 0) };
  });
  if (selections.some((row) => row.includes(''))) {
    return { kind: 'incomplete', rows } as const;
  }
  for (const [index, suit] of PRIMIERA_SUITS.entries()) {
    const ranks = selections.map((row) => row[index]).filter((rank) => rank !== 'assente');
    if (new Set(ranks).size !== ranks.length) return { kind: 'duplicate', suit, rows } as const;
  }

  // In Scopone both sides can compare the total from three suits if neither has four.
  const requiredSuits =
    variant === 'scopone' && rows.every(({ values }) => values.length === 3) ? 3 : 4;
  const eligible = rows.map(({ values, total }) => (values.length === requiredSuits ? total : 0));
  const best = Math.max(0, ...eligible);
  if (best === 0) return { kind: 'no-point', rows } as const;
  const winner = eligible.indexOf(best);
  if (eligible.lastIndexOf(best) !== winner) return { kind: 'tie', rows } as const;
  return { kind: 'winner', winner, rows } as const;
}
