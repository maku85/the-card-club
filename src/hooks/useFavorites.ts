import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Game } from '@/types';

const FAV_KEY = 'carte.favorites.v1';

export interface UseFavoritesReturn {
  favs: string[];
  ready: boolean;
  toggle: (id: string) => void;
  has: (id: string) => boolean;
}

function readFavorites(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(FAV_KEY) ?? 'null');
    if (Array.isArray(saved)) {
      return [...new Set(saved.filter((id): id is string => typeof id === 'string'))];
    }
  } catch {}
  return [];
}

export function useFavorites(games: readonly Pick<Game, 'id'>[]): UseFavoritesReturn {
  const [stored, setStored] = useState<string[] | null>(null);
  const knownIds = useMemo(() => new Set(games.map(({ id }) => id)), [games]);
  const favs = useMemo(() => stored?.filter((id) => knownIds.has(id)) ?? [], [stored, knownIds]);

  useEffect(() => {
    const loaded = readFavorites();
    setStored((current) => current ?? loaded);
  }, []);

  useEffect(() => {
    if (stored === null) return;
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favs));
    } catch {}
  }, [stored, favs]);

  const toggle = useCallback(
    (id: string) => {
      if (!knownIds.has(id)) return;
      const loaded = stored === null ? readFavorites() : stored;
      setStored((current) => {
        const ids = current ?? loaded;
        return ids.includes(id) ? ids.filter((favorite) => favorite !== id) : [...ids, id];
      });
    },
    [knownIds, stored],
  );
  const has = useCallback((id: string) => favs.includes(id), [favs]);

  return { favs, ready: stored !== null, toggle, has };
}
