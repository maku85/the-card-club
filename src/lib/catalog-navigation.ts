interface CatalogPosition {
  href: string;
  scrollY: number;
  favoritesOnly: boolean;
  filtersOpen: boolean;
  cardId?: string;
}

const storagePrefix = 'carte.catalog.position.';
let nextPosition = 0;
let pendingRules: { path: string; key: string } | undefined;

export function rememberCatalogPosition(
  gameId: string,
  position: Omit<CatalogPosition, 'href' | 'scrollY'>,
) {
  const key = `${Date.now()}-${nextPosition++}`;
  try {
    sessionStorage.setItem(
      storagePrefix + key,
      JSON.stringify({ ...position, href: `/${window.location.search}`, scrollY: window.scrollY }),
    );
    window.history.replaceState({ ...window.history.state, catalogPosition: key }, '');
    pendingRules = { path: `/regole/${gameId}`, key };
  } catch {
    pendingRules = undefined;
  }
}

function readCatalogPosition(key: unknown): CatalogPosition | null {
  if (typeof key !== 'string') return null;
  try {
    const position: CatalogPosition | null = JSON.parse(
      sessionStorage.getItem(storagePrefix + key) ?? 'null',
    );
    if (
      position &&
      typeof position.href === 'string' &&
      (position.href === '/' || position.href.startsWith('/?')) &&
      Number.isFinite(position.scrollY) &&
      position.scrollY >= 0
    )
      return position;
  } catch {}
  return null;
}

export function restoreCatalogPosition() {
  pendingRules = undefined;
  const position = readCatalogPosition(window.history.state?.catalogPosition);
  return position?.href === `/${window.location.search}` ? position : null;
}

export function getCatalogReturnHref(gameId: string): string | null {
  const path = `/regole/${gameId}`;
  const route = window.location.pathname.replace(/\/$/, '');
  if (pendingRules?.path === path && route === path) {
    window.history.replaceState(
      { ...window.history.state, catalogReturn: { path, key: pendingRules.key } },
      '',
    );
    pendingRules = undefined;
  }
  const entry = window.history.state?.catalogReturn;
  return entry?.path === route && route === path
    ? (readCatalogPosition(entry.key)?.href ?? null)
    : null;
}
