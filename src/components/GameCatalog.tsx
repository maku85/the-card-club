'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ChipGroup, DeckBackCard, GameCard } from '@/components/GameComponents';
import { Combinatore, GlossarioModal, MazziModal, ScoreboardModal } from '@/components/Modals';
import { useFavorites } from '@/hooks/useFavorites';
import { DECK_TO_TAB } from '@/lib/decks';
import { complexityDots } from '@/lib/format';
import { supportsPlayerCount } from '@/lib/players';
import { normalizeSearchText } from '@/lib/search';
import type { Complexity, Game, GameCategory, GlossaryEntry, MazziData } from '@/types';

const DECKS = ['Latini', 'Francesi', 'Tedeschi', 'Speciali'] as const;

const CATEGORIES: GameCategory[] = ['Pesca', 'Prese', 'Rummy', 'Banco', 'Solitario', 'Party'];

interface Bucket<T> {
  label: string;
  test: (v: T) => boolean;
}

const PLAYER_BUCKETS = [
  { label: 'Solitario', min: 1 },
  { label: '2', min: 2 },
  { label: '3', min: 3 },
  { label: '4', min: 4 },
  { label: '5+', min: 5, max: Infinity, srLabel: '5 o più giocatori' },
];
const DURATION_BUCKETS: Bucket<number>[] = [
  { label: "< 15'", test: (m) => m <= 15 },
  { label: "15-30'", test: (m) => m > 15 && m <= 30 },
  { label: "30-60'", test: (m) => m > 30 && m <= 60 },
  { label: "> 60'", test: (m) => m > 60 },
];
const COMPLEXITY: { label: string; value: Complexity; srLabel: string }[] = [1, 2, 3].map((c) => ({
  label: complexityDots(c),
  value: c as Complexity,
  srLabel: `${c} su 3`,
}));

interface GameCatalogProps {
  games: Game[];
  glossary: GlossaryEntry[];
  mazzi: MazziData;
}

export function GameCatalog({ games, glossary, mazzi }: GameCatalogProps) {
  const fav = useFavorites(games);
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [decks, setDecks] = useState<string[]>([]);
  const [playerBucket, setPlayerBucket] = useState<string | null>(null);
  const [durationBucket, setDurationBucket] = useState<string | null>(null);
  const [complexity, setComplexity] = useState<number | null>(null);
  const [category, setCategory] = useState<GameCategory | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [showGlossario, setShowGlossario] = useState(false);
  const [showMazzi, setShowMazzi] = useState(false);
  const [showCombinatore, setShowCombinatore] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);

  const handleOpenGame = (game: Game) => {
    router.push(`/regole/${game.id}`);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
        const pb = PLAYER_BUCKETS.find((b) => b.label === playerBucket);
        if (!pb || !supportsPlayerCount(g, pb.min, pb.max)) return false;
      }
      if (durationBucket) {
        const db = DURATION_BUCKETS.find((b) => b.label === durationBucket);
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

  const clearFilters = () => {
    setQuery('');
    setDecks([]);
    setPlayerBucket(null);
    setDurationBucket(null);
    setComplexity(null);
    setCategory(null);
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
    handleOpenGame(pick);
  };

  return (
    <div className="app">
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
            Pesca a caso
          </button>
        </nav>
      </header>

      <nav className="mobile-nav">
        <button type="button" onClick={() => setShowGlossario(true)}>
          <span className="mobile-nav-icon" aria-hidden="true">
            📖
          </span>
          <span>Glossario</span>
        </button>
        <button type="button" onClick={() => setShowMazzi(true)}>
          <span className="mobile-nav-icon" aria-hidden="true">
            🃏
          </span>
          <span>Mazzi</span>
        </button>
        <button type="button" onClick={() => setShowCombinatore(true)}>
          <span className="mobile-nav-icon" aria-hidden="true">
            ⚙️
          </span>
          <span>Mixer</span>
        </button>
        <button type="button" onClick={() => setShowScoreboard(true)}>
          <span className="mobile-nav-icon" aria-hidden="true">
            📝
          </span>
          <span>Punti</span>
        </button>
        <button
          type="button"
          onClick={pickRandom}
          className="mobile-nav-cta"
          disabled={filtered.length === 0}
        >
          <span className="mobile-nav-icon" aria-hidden="true">
            🎲
          </span>
          <span>Pesca</span>
        </button>
      </nav>

      <section className="hero">
        <h1 className="hero-title">
          The <em>Card</em> Club.
        </h1>

        <div className="search">
          <span className="search-icon">⌕</span>
          <input
            type="text"
            placeholder="Cerca un gioco o un mazzo…"
            aria-label="Cerca un gioco"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setQuery('')}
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
        <span>Filtri{anyFilter ? ' ·' : ''}</span>
        <span className="count">
          {filtered.length} {filtered.length === 1 ? 'gioco' : 'giochi'}
        </span>
        <span aria-hidden="true">{filtersOpen ? '▲' : '▼'}</span>
      </button>

      <section className={`filters ${filtersOpen ? 'is-open' : ''}`} id="sfoglia">
        <ChipGroup
          label="Mazzo"
          multi
          options={DECKS.map((d) => ({ label: d, value: d }))}
          value={decks}
          onChange={setDecks}
        />
        <ChipGroup
          label="Giocatori"
          options={PLAYER_BUCKETS}
          value={playerBucket}
          onChange={(v) => setPlayerBucket(v as string | null)}
        />
        <ChipGroup
          label="Durata"
          options={DURATION_BUCKETS.map((b) => ({ label: b.label }))}
          value={durationBucket}
          onChange={(v) => setDurationBucket(v as string | null)}
        />
        <ChipGroup
          label="Difficoltà"
          options={COMPLEXITY}
          value={complexity}
          onChange={(v) => setComplexity(v as number | null)}
        />
        <ChipGroup
          label="Tipo"
          options={CATEGORIES.map((c) => ({ label: c }))}
          value={category}
          onChange={(v) => setCategory(v as GameCategory | null)}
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
          <span className="count">
            {filtered.length} {filtered.length === 1 ? 'gioco' : 'giochi'}
          </span>
          {anyFilter && (
            <button type="button" className="clear-link" onClick={clearFilters}>
              azzera
            </button>
          )}
        </div>
      </section>

      <section className="deck-grid">
        {filtered.length > 0 && <DeckBackCard onPick={pickRandom} />}
        {filtered.map((g) => (
          <div key={g.id} data-id={g.id} className="card-wrap">
            <GameCard game={g} isFav={fav.has(g.id)} onToggleFav={fav.toggle} />
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="empty">
            <p>Nessuna mano corrisponde.</p>
            <button type="button" className="clear-link" onClick={clearFilters}>
              azzera filtri
            </button>
            {games.length > 0 && (
              <button type="button" className="clear-link" onClick={clearFiltersAndPick}>
                Azzera e pesca
              </button>
            )}
          </div>
        )}
      </section>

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
