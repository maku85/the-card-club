import type { Game } from '@/types';

export function supportsPlayerCount(game: Game, min: number, max = min): boolean {
  const counts = game.scoring?.playerCounts;
  if (counts) return counts.some((count) => count >= min && count <= max);
  return game.players[0] <= max && game.players[1] >= min;
}
