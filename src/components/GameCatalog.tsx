'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Combinatore } from '@/components/Combinatore';
import { ChipGroup, DeckBackCard, GameCard } from '@/components/GameComponents';
import { GlossarioModal } from '@/components/GlossarioModal';
import { MazziModal } from '@/components/MazziModal';
import { ScoreboardModal } from '@/components/ScoreboardModal';
import { useFavorites } from '@/hooks/useFavorites';
import { rememberCatalogPosition, restoreCatalogPosition } from '@/lib/catalog-navigation';
import { DECK_TO_TAB } from '@/lib/decks.mjs';
import { complexityDots, fmtDuration, fmtPlayersLabel } from '@/lib/format';
import { supportsPlayerCount } from '@/lib/players';
import { normalizeSearchText } from '@/lib/search';
import type { Complexity, Game, GameCategory, GlossaryEntry, MazziData } from '@/types';

const DECKS = ['Latini', 'Francesi', 'Tedeschi', 'Speciali'] as const;

const CATEGORIES: GameCategory[] = ['Pesca', 'Prese', 'Rummy', 'Banco', 'Solitario', 'Party'];

type MobileNavIconName = 'glossary' | 'decks' | 'combinator' | 'scoreboard' | 'pick';

function MobileNavIcon({ name }: { name: MobileNavIconName }) {
  return (
    <svg
      className="mobile-nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'glossary' && (
        <>
          <path d="M12 6.5C9.5 4.5 6.5 4.5 3 5.5v13c3.5-1 6.5-1 9 1 2.5-2 5.5-2 9-1v-13c-3.5-1-6.5-1-9 1Z" />
          <path d="M12 6.5v13M6 9h3M15 9h3" />
        </>
      )}
      {name === 'decks' && (
        <>
          <rect x="5" y="3" width="13" height="17" rx="2" />
          <path d="M8 6h7M8 9h5M8 17h4M8 20h9a2 2 0 0 0 2-2V6" />
        </>
      )}
      {name === 'combinator' && (
        <>
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="9" cy="6" r="2" fill="var(--bg)" />
          <circle cx="15" cy="12" r="2" fill="var(--bg)" />
          <circle cx="10" cy="18" r="2" fill="var(--bg)" />
        </>
      )}
      {name === 'scoreboard' && (
        <>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 8h8M8 12h3M8 16h3M14 12l1 1 2-2M14 16l1 1 2-2" />
        </>
      )}
      {name === 'pick' && (
        <>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8" cy="8" r="1" fill="currentColor" />
          <circle cx="16" cy="8" r="1" fill="currentColor" />
          <circle cx="12" cy="12" r="1" fill="currentColor" />
          <circle cx="8" cy="16" r="1" fill="currentColor" />
          <circle cx="16" cy="16" r="1" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

const PLAYER_BUCKETS = [
  { label: 'Solitario', value: '1', min: 1 },
  { label: '2', value: '2', min: 2 },
  { label: '3', value: '3', min: 3 },
  { label: '4', value: '4', min: 4 },
  { label: '5+', value: '5-plus', min: 5, max: Infinity, srLabel: '5 o più giocatori' },
];
const DURATION_BUCKETS = [
  { label: 'Fino a 15 min', value: 'up-to-15', test: (m: number) => m <= 15 },
  { label: '16–30 min', value: '16-30', test: (m: number) => m > 15 && m <= 30 },
  { label: '31–60 min', value: '31-60', test: (m: number) => m > 30 && m <= 60 },
  { label: 'Oltre 60 min', value: 'over-60', test: (m: number) => m > 60 },
];
const COMPLEXITY: { label: string; value: Complexity; srLabel: string }[] = [1, 2, 3].map((c) => ({
  label: complexityDots(c),
  value: c as Complexity,
  srLabel: `${c} su 3`,
}));

interface CatalogFilters {
  query: string;
  decks: string[];
  playerBucket: string | null;
  durationBucket: string | null;
  complexity: number | null;
  category: GameCategory | null;
}

const emptyFilters: CatalogFilters = {
  query: '',
  decks: [],
  playerBucket: null,
  durationBucket: null,
  complexity: null,
  category: null,
};

function readFilters(params: URLSearchParams): CatalogFilters {
  const decks = params.getAll('mazzo');
  return {
    query: params.get('q') ?? '',
    decks: DECKS.filter((deck) => decks.includes(deck)),
    playerBucket:
      PLAYER_BUCKETS.find(({ value }) => value === params.get('giocatori'))?.value ?? null,
    durationBucket:
      DURATION_BUCKETS.find(({ value }) => value === params.get('durata'))?.value ?? null,
    complexity:
      COMPLEXITY.find(({ value }) => String(value) === params.get('difficolta'))?.value ?? null,
    category: CATEGORIES.find((category) => category === params.get('tipo')) ?? null,
  };
}

function catalogHref(filters: CatalogFilters): string {
  const params = new URLSearchParams();
  if (normalizeSearchText(filters.query)) params.set('q', filters.query);
  for (const deck of DECKS) {
    if (filters.decks.includes(deck)) params.append('mazzo', deck);
  }
  if (filters.playerBucket) params.set('giocatori', filters.playerBucket);
  if (filters.durationBucket) params.set('durata', filters.durationBucket);
  if (filters.complexity !== null) params.set('difficolta', String(filters.complexity));
  if (filters.category) params.set('tipo', filters.category);
  const query = params.toString();
  return query ? `/?${query}` : '/';
}

interface GameCatalogProps {
  games: Game[];
  glossary: GlossaryEntry[];
  mazzi: MazziData;
}

export function GameCatalog({ games, glossary, mazzi }: GameCatalogProps) {
  const fav = useFavorites(games);
  const router = useRouter();

  const [filters, setFilters] = useState(emptyFilters);
  const { query, decks, playerBucket, durationBucket, complexity, category } = filters;
  const [favOnly, setFavOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [position, setPosition] = useState<ReturnType<typeof restoreCatalogPosition>>(null);

  const [showGlossario, setShowGlossario] = useState(false);
  const [showMazzi, setShowMazzi] = useState(false);
  const [showCombinatore, setShowCombinatore] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);

  useEffect(() => {
    const restored = restoreCatalogPosition();
    setFilters(readFilters(new URLSearchParams(window.location.search)));
    if (restored) {
      setFavOnly(restored.favoritesOnly === true);
      setFiltersOpen(restored.filtersOpen === true);
      setPosition(restored);
    }
  }, []);

  useEffect(() => {
    if (!position || !fav.ready) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: position.scrollY, behavior: 'instant' });
      if (typeof position.cardId === 'string') {
        const card = document.getElementById(`catalog-card-${position.cardId}`);
        card?.focus({ preventScroll: true });
      }
      setPosition(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [fav.ready, position]);

  const updateFilters = (patch: Partial<CatalogFilters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    const href = catalogHref(next);
    if (href !== `/${window.location.search}`) window.history.replaceState(null, '', href);
  };

  const handleOpenGame = (game: Game, favoritesOnly = favOnly) => {
    rememberCatalogPosition(game.id, { favoritesOnly, filtersOpen });
    router.push(`/regole/${game.id}`);
  };

  const scrollToTop = () => {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth';
    window.scrollTo({ top: 0, behavior });
  };

  const searchIndex = useMemo(
    () =>
      games.map((game) => ({
        game,
        names: [game.name, ...(game.aliases ?? [])].map(normalizeSearchText),
        terms: [game.tagline, game.deck, DECK_TO_TAB[game.deck] ?? ''].map(normalizeSearchText),
      })),
    [games],
  );
  const normalizedQuery = normalizeSearchText(query);
  const filtered = useMemo(() => {
    const matches = searchIndex.filter(({ game: g, names, terms }) => {
      if (
        normalizedQuery &&
        !names.some((name) => name.includes(normalizedQuery)) &&
        !terms.some((term) => term.includes(normalizedQuery))
      )
        return false;
      if (decks.length && !decks.includes(DECK_TO_TAB[g.deck] || g.deck)) return false;
      if (playerBucket) {
        const pb = PLAYER_BUCKETS.find((b) => b.value === playerBucket);
        if (!pb || !supportsPlayerCount(g, pb.min, pb.max)) return false;
      }
      if (durationBucket) {
        const db = DURATION_BUCKETS.find((b) => b.value === durationBucket);
        if (!db?.test(g.minutes)) return false;
      }
      if (complexity != null && g.complexity !== complexity) return false;
      if (category && g.category !== category) return false;
      if (favOnly && !fav.has(g.id)) return false;
      return true;
    });
    if (normalizedQuery) {
      matches.sort(
        (a, b) =>
          Number(b.names.includes(normalizedQuery)) - Number(a.names.includes(normalizedQuery)),
      );
    }
    return matches.map(({ game }) => game);
  }, [
    searchIndex,
    normalizedQuery,
    decks,
    playerBucket,
    durationBucket,
    complexity,
    category,
    favOnly,
    fav.has,
  ]);

  const anyFilter =
    decks.length ||
    playerBucket ||
    durationBucket ||
    complexity != null ||
    category ||
    normalizedQuery ||
    favOnly;

  const activeFilterCount =
    decks.length +
    Number(Boolean(playerBucket)) +
    Number(Boolean(durationBucket)) +
    Number(complexity !== null) +
    Number(Boolean(category)) +
    Number(Boolean(normalizedQuery)) +
    Number(favOnly);

  const activeFilters = [
    ...(normalizedQuery ? [{ label: `Ricerca: ${query}`, key: 'query' }] : []),
    ...decks.map((deck) => ({ label: `Mazzo: ${deck}`, key: `deck:${deck}` })),
    ...(playerBucket
      ? [
          {
            label: `Giocatori: ${PLAYER_BUCKETS.find((bucket) => bucket.value === playerBucket)?.label}`,
            key: 'players',
          },
        ]
      : []),
    ...(durationBucket
      ? [
          {
            label: `Durata: ${DURATION_BUCKETS.find((bucket) => bucket.value === durationBucket)?.label}`,
            key: 'duration',
          },
        ]
      : []),
    ...(complexity !== null
      ? [
          {
            label: `Difficoltà: ${COMPLEXITY.find((item) => item.value === complexity)?.srLabel}`,
            key: 'complexity',
          },
        ]
      : []),
    ...(category ? [{ label: `Tipo: ${category}`, key: 'category' }] : []),
    ...(favOnly ? [{ label: 'Preferiti', key: 'favorites' }] : []),
  ];

  const removeFilter = (key: string) => {
    if (key === 'query') updateFilters({ query: '' });
    else if (key.startsWith('deck:')) {
      const deck = key.slice('deck:'.length);
      updateFilters({ decks: decks.filter((activeDeck) => activeDeck !== deck) });
    } else if (key === 'players') updateFilters({ playerBucket: null });
    else if (key === 'duration') updateFilters({ durationBucket: null });
    else if (key === 'complexity') updateFilters({ complexity: null });
    else if (key === 'category') updateFilters({ category: null });
    else if (key === 'favorites') setFavOnly(false);
  };

  const clearFilters = () => {
    updateFilters(emptyFilters);
    setFavOnly(false);
  };

  const pickRandom = () => {
    if (filtered.length === 0) return;
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    handleOpenGame(pick);
  };

  const clearFiltersAndPick = () => {
    if (games.length === 0) return;
    clearFilters();
    const pick = games[Math.floor(Math.random() * games.length)];
    handleOpenGame(pick, false);
  };

  return (
    <div className="app">
      <a className="skip-link" href="#risultati">
        Vai ai giochi
      </a>
      <header className="topbar">
        <button type="button" className="logo" onClick={scrollToTop} aria-label="Torna su">
          <span className="logo-mark">♠</span>
          <span className="logo-name">
            The <span className="logo-dot">Card</span> Club
          </span>
        </button>
        <nav className="topnav">
          <button type="button" onClick={() => setShowMazzi(true)}>
            Mazzi
          </button>
          <button type="button" onClick={() => setShowGlossario(true)}>
            Glossario
          </button>
          <button type="button" onClick={() => setShowCombinatore(true)}>
            Combinatore
          </button>
          <button type="button" onClick={() => setShowScoreboard(true)}>
            Segnapunti
          </button>
          <button
            type="button"
            onClick={pickRandom}
            className="topnav-cta"
            disabled={filtered.length === 0}
          >
            Pesca tra i risultati
          </button>
        </nav>
      </header>

      <nav className="mobile-nav">
        <button type="button" onClick={() => setShowGlossario(true)}>
          <MobileNavIcon name="glossary" />
          <span>Glossario</span>
        </button>
        <button type="button" onClick={() => setShowMazzi(true)}>
          <MobileNavIcon name="decks" />
          <span>Mazzi</span>
        </button>
        <button type="button" onClick={() => setShowCombinatore(true)}>
          <MobileNavIcon name="combinator" />
          <span>Combinatore</span>
        </button>
        <button type="button" onClick={() => setShowScoreboard(true)}>
          <MobileNavIcon name="scoreboard" />
          <span>Segnapunti</span>
        </button>
        <button
          type="button"
          onClick={pickRandom}
          className="mobile-nav-cta"
          disabled={filtered.length === 0}
          aria-label="Pesca tra i risultati"
        >
          <MobileNavIcon name="pick" />
          <span>Pesca</span>
        </button>
      </nav>

      <main>
        <section className="hero">
          <h1 className="hero-title">
            The <em>Card</em> Club.
          </h1>

          <div className="search">
            <svg
              className="search-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.5 4.5" />
            </svg>
            <input
              type="text"
              placeholder="Cerca un gioco o un mazzo…"
              aria-label="Cerca un gioco"
              value={query}
              onChange={(e) => updateFilters({ query: e.target.value })}
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => updateFilters({ query: '' })}
                aria-label="Cancella ricerca"
              >
                ×
              </button>
            )}
          </div>
        </section>

        <button
          type="button"
          className="filters-toggle"
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          aria-controls="sfoglia"
        >
          <span>Filtri{activeFilterCount ? ` · ${activeFilterCount}` : ''}</span>
          <span className="count" aria-hidden="true">
            {filtered.length} {filtered.length === 1 ? 'gioco' : 'giochi'}
          </span>
          <span aria-hidden="true">{filtersOpen ? '▲' : '▼'}</span>
        </button>

        {activeFilters.length > 0 && (
          <fieldset className="active-filter-summary">
            <legend className="sr-only">Filtri attivi</legend>
            {activeFilters.map(({ label, key }) => (
              <button
                type="button"
                key={key}
                className="active-filter-chip"
                onClick={() => removeFilter(key)}
                aria-label={`Rimuovi filtro ${label}`}
              >
                {label} <span aria-hidden="true">×</span>
              </button>
            ))}
          </fieldset>
        )}

        <section className={`filters ${filtersOpen ? 'is-open' : ''}`} id="sfoglia">
          <ChipGroup
            label="Mazzo"
            multi
            options={DECKS.map((d) => ({ label: d, value: d }))}
            value={decks}
            onChange={(decks) => updateFilters({ decks })}
          />
          <ChipGroup
            label="Giocatori"
            options={PLAYER_BUCKETS}
            value={playerBucket}
            onChange={(v) => updateFilters({ playerBucket: v as string | null })}
          />
          <ChipGroup
            label="Durata"
            options={DURATION_BUCKETS}
            value={durationBucket}
            onChange={(v) => updateFilters({ durationBucket: v as string | null })}
          />
          <ChipGroup
            label="Difficoltà"
            options={COMPLEXITY}
            value={complexity}
            onChange={(v) => updateFilters({ complexity: v as number | null })}
          />
          <ChipGroup
            label="Tipo"
            options={CATEGORIES.map((c) => ({ label: c }))}
            value={category}
            onChange={(v) => updateFilters({ category: v as GameCategory | null })}
          />

          <div className="filter-status">
            <button
              type="button"
              aria-pressed={favOnly}
              className={`chip chip-fav ${favOnly ? 'is-active' : ''}`}
              onClick={() => setFavOnly((v) => !v)}
            >
              ★ Preferiti{fav.favs.length ? ` · ${fav.favs.length}` : ''}
            </button>
            <span className="count" aria-hidden="true">
              {filtered.length} {filtered.length === 1 ? 'gioco' : 'giochi'}
            </span>
            {anyFilter && (
              <button type="button" className="clear-link" onClick={clearFilters}>
                azzera
              </button>
            )}
          </div>
        </section>

        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {filtered.length} {filtered.length === 1 ? 'gioco trovato' : 'giochi trovati'}
        </p>
        <h2 className="sr-only" id="risultati-titolo">
          Giochi
        </h2>
        <section
          className="deck-grid"
          id="risultati"
          aria-labelledby="risultati-titolo"
          tabIndex={-1}
        >
          {filtered.length > 0 && <DeckBackCard onPick={pickRandom} />}
          {filtered.map((g) => (
            <div key={g.id} data-id={g.id} className="card-wrap">
              <GameCard
                game={g}
                isFav={fav.has(g.id)}
                onToggleFav={fav.toggle}
                onOpen={() =>
                  rememberCatalogPosition(g.id, {
                    favoritesOnly: favOnly,
                    filtersOpen,
                    cardId: g.id,
                  })
                }
              />
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="empty">
              <p>
                {favOnly && fav.favs.length === 0
                  ? 'Nessun preferito salvato.'
                  : 'Nessun gioco con questi filtri.'}
              </p>
              {anyFilter && (
                <button type="button" className="clear-link" onClick={clearFilters}>
                  azzera filtri
                </button>
              )}
              {games.length > 0 && anyFilter && (
                <button type="button" className="clear-link" onClick={clearFiltersAndPick}>
                  Azzera e pesca
                </button>
              )}
            </div>
          )}
        </section>
        <section className="print-results" aria-label="Risultati filtrati">
          <h2>Giochi trovati · {filtered.length}</h2>
          <ul>
            {filtered.map((game) => (
              <li key={game.id}>
                <h3>{game.name}</h3>
                <p className="print-result-meta">
                  {game.category} · {game.deck} · {fmtPlayersLabel(game.players)} ·{' '}
                  {fmtDuration(game.minutes)}
                </p>
                <p>{game.tagline}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      {showGlossario && (
        <GlossarioModal
          open={showGlossario}
          onClose={() => setShowGlossario(false)}
          glossary={glossary}
        />
      )}
      {showMazzi && (
        <MazziModal
          open={showMazzi}
          onClose={() => setShowMazzi(false)}
          onPickGame={handleOpenGame}
          games={games}
          mazzi={mazzi}
        />
      )}
      {showCombinatore && (
        <Combinatore
          open={showCombinatore}
          onClose={() => setShowCombinatore(false)}
          onPickGame={handleOpenGame}
          games={games}
        />
      )}
      {showScoreboard && (
        <ScoreboardModal open={showScoreboard} onClose={() => setShowScoreboard(false)} />
      )}

      <footer className="footbar">
        <span>The Card Club</span>
        <span className="footbar-suits">♠ ♥ ♦ ♣</span>
      </footer>
    </div>
  );
}
