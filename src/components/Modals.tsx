'use client';

import Image from 'next/image';
import type React from 'react';
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { DECK_TO_TAB } from '@/lib/decks';
import { complexityDots, fmtDuration } from '@/lib/format';
import { supportsPlayerCount } from '@/lib/players';
import {
  emptyRow,
  getLegacyTeamGroups,
  getScoreboardOutcome,
  getScoreboardPlayerCounts,
  getScoreboardTotals,
  hasActiveScoreboardDraft,
  loadLegacyTeamScoreboard,
  loadScoreboard,
  migrateTeamScoreboard,
  type RoundCategories,
  resizeTextRow,
  type ScoreboardState,
  saveScoreboard,
  validateScoreRound,
} from '@/lib/scoreboard';
import { normalizeSearchText } from '@/lib/search';
import type { Game, GlossaryEntry, MazziData, ScoreCategory } from '@/types';
import { BastoniIcon, CoppeIcon, DenariIcon, SpadeIcon } from './SuitIcon';

const ITALIAN_SUIT_LABELS: Record<string, string> = {
  coppe: 'Coppe',
  denari: 'Denari',
  bastoni: 'Bastoni',
  spade: 'Spade',
  '♥': 'Cuori',
  '♦': 'Quadri',
  '♠': 'Picche',
  '♣': 'Fiori',
  '🔔': 'Campanelli',
  '🍂': 'Foglie',
  '🌰': 'Ghiande',
};
const ITALIAN_SUIT_COMPS: Record<string, React.ComponentType<{ size?: number }>> = {
  coppe: CoppeIcon,
  denari: DenariIcon,
  bastoni: BastoniIcon,
  spade: SpadeIcon,
};

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  label: string;
}

export function Modal({ open, onClose, children, size = 'md', label }: ModalProps) {
  const modalRef = useRef<HTMLElement>(null);
  // Callers pass inline arrows; a ref keeps the effect from re-running (and stealing focus) on every render.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const focusableElements = modalRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea, input:not([disabled]), select, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusableElements || focusableElements.length === 0) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          } else if (!modalRef.current?.contains(document.activeElement)) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          } else if (!modalRef.current?.contains(document.activeElement)) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    modalRef.current?.querySelector<HTMLButtonElement>('.sheet-close')?.focus();

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      if (opener?.isConnected) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="sheet-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <article
        ref={modalRef}
        className={`sheet sheet-${size}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="sheet-close" onClick={onClose} aria-label="Chiudi">
          <span aria-hidden="true">×</span>
          <span>Chiudi</span>
        </button>
        {children}
      </article>
    </div>
  );
}

interface GlossarioModalProps {
  open: boolean;
  onClose: () => void;
  glossary: GlossaryEntry[];
}

export function GlossarioModal({ open, onClose, glossary }: GlossarioModalProps) {
  return (
    <Modal open={open} onClose={onClose} size="md" label="Glossario">
      <header className="sheet-head">
        <div className="sheet-deck">Lessico</div>
        <h2 className="sheet-title">Glossario</h2>
        <p className="sheet-tagline">I termini che tornano da un tavolo all'altro.</p>
      </header>
      <dl className="glossary">
        {glossary.map((g) => (
          <div className="glossary-row" key={g.term}>
            <dt>{g.term}</dt>
            <dd>{g.defn}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

interface MazziModalProps {
  open: boolean;
  onClose: () => void;
  onPickGame: (game: Game) => void;
  games: Game[];
  mazzi: MazziData;
}

export function MazziModal({ open, onClose, onPickGame, games, mazzi }: MazziModalProps) {
  const [tab, setTab] = useState('Latini');
  const m = mazzi[tab];
  const linkedGames = games.filter((g) => DECK_TO_TAB[g.deck] === tab);
  const classicGamesByName = new Map<string, Game>();
  for (const game of linkedGames) {
    for (const name of [game.name, ...(game.aliases ?? [])]) {
      classicGamesByName.set(normalizeSearchText(name), game);
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" label="Mazzi">
      <header className="sheet-head">
        <div className="sheet-deck">{m.eyebrow}</div>
        <h2 className="sheet-title">{m.title}</h2>
        <p className="sheet-tagline">{m.blurb}</p>
        <div className="mazzi-tabs">
          {Object.keys(mazzi).map((k) => (
            <button
              type="button"
              key={k}
              aria-pressed={k === tab}
              className={`mazzi-tab ${k === tab ? 'is-active' : ''}`}
              onClick={() => setTab(k)}
            >
              {k}
            </button>
          ))}
        </div>
      </header>

      {m.suits.length > 0 && (
        <section className="mazzi-suits">
          {m.suits.map((s) => {
            const C = ITALIAN_SUIT_COMPS[s];
            return (
              <div className="mazzi-suit" key={s}>
                {C ? <C size={32} /> : <span className="mazzi-suit-char">{s}</span>}
                <span className="mazzi-suit-label">{ITALIAN_SUIT_LABELS[s] || s}</span>
              </div>
            );
          })}
        </section>
      )}

      <section className="sheet-body">
        {/* Immagine di copertina premium */}
        <div className="mazzi-cover-container">
          <Image
            src={`/images/decks/${tab.toLowerCase()}.webp`}
            alt={`${m.title} Cover`}
            fill
            sizes="(max-width: 768px) 100vw, 800px"
            priority
            className="mazzi-cover-img"
          />
        </div>

        {/* Griglia di metadati tecnici */}
        {(m.composition || m.diffusion) && (
          <div className="mazzi-specs-grid">
            {m.composition && (
              <div className="mazzi-spec-card">
                <span className="mazzi-spec-label">Composizione</span>
                <span className="mazzi-spec-value">{m.composition}</span>
              </div>
            )}
            {m.diffusion && (
              <div className="mazzi-spec-card">
                <span className="mazzi-spec-label">Diffusione</span>
                <span className="mazzi-spec-value">{m.diffusion}</span>
              </div>
            )}
          </div>
        )}

        {/* Grandi Classici Storici */}
        {m.classicGames && m.classicGames.length > 0 && (
          <div className="mazzi-classics">
            <h3>Grandi Classici Storici</h3>
            <div className="mazzi-classics-list">
              {m.classicGames.map((classicName) => {
                const game = classicGamesByName.get(normalizeSearchText(classicName));
                return game ? (
                  <button
                    type="button"
                    className="mazzi-classic-tag"
                    key={classicName}
                    onClick={() => {
                      onClose();
                      onPickGame(game);
                    }}
                  >
                    {classicName}
                  </button>
                ) : (
                  <span className="mazzi-classic-tag" key={classicName}>
                    {classicName}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <h3>Da sapere</h3>
        <ul>
          {m.notes.map((n, i) => (
            <li key={i}>{renderFormattedText(n)}</li>
          ))}
        </ul>

        {/* La Carta Simbolo */}
        {m.signatureCard && (
          <div className="mazzi-signature-card">
            <h3>La Carta Simbolo: {m.signatureCard.name}</h3>
            <p>{m.signatureCard.desc}</p>
          </div>
        )}

        {/* Aneddoto e Curiosità */}
        {m.trivia && (
          <div className="mazzi-trivia-banner">
            <span className="mazzi-trivia-icon">💡</span>
            <div className="mazzi-trivia-content">
              <span className="mazzi-trivia-label">Curiosità & Superstizione</span>
              <p className="mazzi-trivia-text">{m.trivia}</p>
            </div>
          </div>
        )}

        {linkedGames.length > 0 && (
          <>
            <h3>Giochi con questo mazzo</h3>
            <div className="mazzi-games">
              {linkedGames.map((g) => (
                <button
                  type="button"
                  key={g.id}
                  className="mazzi-game"
                  onClick={() => {
                    onClose();
                    onPickGame(g);
                  }}
                >
                  <span className="mazzi-game-name">{g.name}</span>
                  <span className="mazzi-game-meta">
                    {g.minutes < 60 ? `${g.minutes}'` : `${Math.floor(g.minutes / 60)}h`} &middot;{' '}
                    {g.players[0] === g.players[1]
                      ? g.players[0]
                      : `${g.players[0]}–${g.players[1]}`}{' '}
                    giocatori
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </Modal>
  );
}

interface CombinatoreProps {
  open: boolean;
  onClose: () => void;
  onPickGame: (game: Game) => void;
  games: Game[];
}

export function Combinatore({ open, onClose, onPickGame, games }: CombinatoreProps) {
  const [selectedPlayers, setPlayers] = useState(4);
  const [maxMinutes, setMaxMinutes] = useState(60);
  const [maxComplexity, setMaxComplexity] = useState(2);
  const [showAllMatches, setShowAllMatches] = useState(false);
  const minPlayers = games.length ? Math.min(...games.map((game) => game.players[0])) : 1;
  const maxPlayers = games.length ? Math.max(...games.map((game) => game.players[1])) : 1;
  const players = Math.max(minPlayers, Math.min(maxPlayers, selectedPlayers));

  const matches = useMemo(() => {
    return games.filter((g) => {
      if (!supportsPlayerCount(g, players)) return false;
      if (g.minutes > maxMinutes) return false;
      if (g.complexity > maxComplexity) return false;
      return true;
    });
  }, [games, players, maxMinutes, maxComplexity]);

  const suggestions = useMemo(() => {
    if (matches.length > 0) return [];

    const timeLimit = games
      .filter((game) => supportsPlayerCount(game, players) && game.complexity <= maxComplexity)
      .map((game) => game.minutes)
      .filter((minutes) => minutes > maxMinutes && minutes <= 120)
      .sort((a, b) => a - b)[0];
    const difficultyLimit = games
      .filter((game) => supportsPlayerCount(game, players) && game.minutes <= maxMinutes)
      .map((game) => game.complexity)
      .filter((complexity) => complexity > maxComplexity)
      .sort((a, b) => a - b)[0];
    const playerCounts = [
      ...new Set(
        games.flatMap(
          (game) =>
            game.scoring?.playerCounts ??
            Array.from(
              { length: game.players[1] - game.players[0] + 1 },
              (_, index) => game.players[0] + index,
            ),
        ),
      ),
    ];
    const alternativePlayers = playerCounts
      .filter(
        (count) =>
          count !== players &&
          games.some(
            (game) =>
              supportsPlayerCount(game, count) &&
              game.minutes <= maxMinutes &&
              game.complexity <= maxComplexity,
          ),
      )
      .sort((a, b) => Math.abs(a - players) - Math.abs(b - players) || a - b)[0];

    return [
      ...(timeLimit !== undefined && timeLimit <= 120
        ? [
            {
              label: `Porta il tempo max a ${fmtDuration(Math.ceil(timeLimit / 15) * 15)}`,
              apply: () => setMaxMinutes(Math.ceil(timeLimit / 15) * 15),
            },
          ]
        : []),
      ...(difficultyLimit !== undefined
        ? [
            {
              label: `Porta la difficoltà max a ${difficultyLimit} su 3`,
              apply: () => setMaxComplexity(difficultyLimit),
            },
          ]
        : []),
      ...(alternativePlayers !== undefined
        ? [
            {
              label: `Prova con ${alternativePlayers} giocatori`,
              apply: () => setPlayers(alternativePlayers),
            },
          ]
        : []),
    ];
  }, [games, matches.length, players, maxMinutes, maxComplexity]);

  const propose = () => {
    if (!matches.length) return;
    const pick = matches[Math.floor(Math.random() * matches.length)];
    onClose();
    onPickGame(pick);
  };

  return (
    <Modal open={open} onClose={onClose} size="md" label="Combinatore">
      <header className="sheet-head">
        <div className="sheet-deck">Indicami una mano</div>
        <h2 className="sheet-title">Combinatore</h2>
        <p className="sheet-tagline">
          Tre parametri, una proposta. Scegliamo insieme. I filtri del catalogo non si applicano
          qui.
        </p>
        <p className="combo-guidance">
          Partiamo da 4 giocatori, 60 minuti e difficoltà massima 2. La difficoltà selezionata è un
          limite massimo.
        </p>
      </header>

      <section className="combo-controls">
        <label className="combo-row">
          <span className="combo-label">Giocatori esatti</span>
          <div className="combo-input">
            <input
              type="range"
              min={minPlayers}
              max={maxPlayers}
              disabled={minPlayers === maxPlayers}
              value={players}
              onChange={(e) => setPlayers(+e.target.value)}
            />
            <span className="combo-value">{players}</span>
          </div>
        </label>
        <label className="combo-row">
          <span className="combo-label">Tempo max</span>
          <div className="combo-input">
            <input
              type="range"
              min="15"
              max="120"
              step="15"
              value={maxMinutes}
              onChange={(e) => setMaxMinutes(+e.target.value)}
            />
            <span className="combo-value">{fmtDuration(maxMinutes)}</span>
          </div>
        </label>
        {/* div, not label: a label wrapping buttons forwards clicks on its text to the first button */}
        {/* biome-ignore lint/a11y/useSemanticElements: fieldset brings default border/padding and flex quirks */}
        <div className="combo-row" role="group" aria-label="Difficoltà max">
          <span className="combo-label">Difficoltà max</span>
          <div className="combo-chips">
            {([1, 2, 3] as const).map((c) => (
              <button
                type="button"
                key={c}
                aria-pressed={c === maxComplexity}
                className={`chip ${c === maxComplexity ? 'is-active' : ''}`}
                onClick={() => setMaxComplexity(c)}
              >
                <span aria-hidden="true">{complexityDots(c)}</span>
                <span className="sr-only">Difficoltà {c} su 3</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="combo-result">
        <div className="combo-count">
          {matches.length} {matches.length === 1 ? 'mano possibile' : 'mani possibili'}
        </div>
        <button type="button" className="combo-cta" onClick={propose} disabled={!matches.length}>
          ◆ Pesca per me
        </button>
        {matches.length > 0 && (
          <ul className="combo-list">
            {matches.slice(0, showAllMatches ? undefined : 6).map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  className="combo-game"
                  onClick={() => {
                    onClose();
                    onPickGame(g);
                  }}
                >
                  <span>{g.name}</span>
                  <span className="combo-game-meta">
                    {g.deck} · {fmtDuration(g.minutes)} · difficoltà {g.complexity}/3
                  </span>
                </button>
              </li>
            ))}
            {matches.length > 6 && (
              <li className="combo-more">
                <button
                  type="button"
                  className="combo-expand"
                  aria-expanded={showAllMatches}
                  onClick={() => setShowAllMatches((shown) => !shown)}
                >
                  {showAllMatches ? 'Mostra meno' : `Mostra altre ${matches.length - 6} proposte`}
                </button>
              </li>
            )}
          </ul>
        )}
        {matches.length === 0 && (
          <div className="combo-empty">
            <p>Nessun gioco corrisponde a questi criteri.</p>
            {suggestions.length > 0 ? (
              <div className="combo-suggestions">
                <span>Puoi provare a:</span>
                {suggestions.map((suggestion) => (
                  <button
                    type="button"
                    className="clear-link"
                    key={suggestion.label}
                    onClick={suggestion.apply}
                  >
                    {suggestion.label}
                  </button>
                ))}
              </div>
            ) : (
              <p>Non trovo alternative con un solo cambiamento. Prova a modificare più criteri.</p>
            )}
          </div>
        )}
      </section>
    </Modal>
  );
}

interface ScoreboardModalProps {
  open: boolean;
  onClose: () => void;
  game?: Game;
}

export function ScoreboardModal({ open, onClose, game }: ScoreboardModalProps) {
  const [legacy] = useState(() =>
    game?.scoring?.unit === 'team'
      ? loadLegacyTeamScoreboard(
          game.id,
          game.scoring.categories?.map((category) => category.key) ?? [],
        )
      : null,
  );
  const [partner, setPartner] = useState<number | null>(null);
  const [migrated, setMigrated] = useState<ScoreboardState>();

  if (legacy && !migrated) {
    const label = (index: number) => legacy.playerNames[index].trim() || `G${index + 1}`;
    const groups =
      legacy.numPlayers === 2 || partner !== null
        ? getLegacyTeamGroups(legacy.numPlayers, partner ?? 1)
        : null;
    return (
      <Modal open={open} onClose={onClose} size="md" label="Converti partita salvata">
        <header className="sheet-head">
          <div className="sheet-deck">{game?.name}</div>
          <h2 className="sheet-title">Converti partita salvata</h2>
        </header>
        <section className="sheet-body">
          <p>
            Il segnapunti ora ha due squadre. I punti e le bozze delle colonne abbinate verranno
            sommati. La partita originale resta salvata nel browser.
          </p>
          {legacy.numPlayers > 2 && (
            <label>
              Compagno di {label(0)}{' '}
              <select
                value={partner ?? ''}
                onChange={(event) =>
                  setPartner(event.target.value === '' ? null : Number(event.target.value))
                }
              >
                <option value="">Scegli un giocatore</option>
                {Array.from({ length: legacy.numPlayers - 1 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    Colonna {index + 2} · {label(index + 1)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {groups && (
            <ul>
              {groups.map((group, index) => (
                <li key={index}>
                  Squadra {index + 1} · {group.map(label).join(' e ')}
                </li>
              ))}
            </ul>
          )}
          <div className="mazzi-tabs">
            <button type="button" className="chip" onClick={onClose}>
              Annulla
            </button>
            <button
              type="button"
              className="chip"
              disabled={!groups}
              onClick={() => groups && setMigrated(migrateTeamScoreboard(legacy, groups))}
            >
              Converti partita
            </button>
          </div>
        </section>
      </Modal>
    );
  }

  return <Scoreboard open={open} onClose={onClose} game={game} migrated={migrated} />;
}

function ArchivedScoreboard({
  state,
  categories,
}: {
  state: ScoreboardState;
  categories?: ScoreCategory[];
}) {
  const drafts = [
    { label: 'Turno', values: state.currentRound },
    ...(categories ?? []).map(({ key, label }) => ({
      label,
      values: state.currentCategoryRound[key],
    })),
  ].filter(({ values }) => values.some((value) => value !== ''));

  return (
    <details>
      <summary>Partita precedente · {state.numPlayers} giocatori</summary>
      <p>Il numero di giocatori di questa partita salvata non è previsto dalle regole attuali.</p>
      <table aria-label="Punti della partita precedente">
        <thead>
          <tr>
            <th scope="col">Turno</th>
            {state.playerNames.map((name, index) => (
              <th key={index} scope="col">
                {name.trim() || `G${index + 1}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {state.scores.map((round, index) => (
            <tr key={index}>
              <th scope="row">{index + 1}</th>
              {round.map((score, column) => (
                <td key={column}>{score}</td>
              ))}
            </tr>
          ))}
          {drafts.map(({ label, values }) => (
            <tr key={label}>
              <th scope="row">Bozza · {label}</th>
              {values.map((value, column) => (
                <td key={column}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function ScoreInput({
  label,
  value,
  error,
  nonnegative,
  onChange,
  onSubmit,
}: {
  label: string;
  value: string;
  error?: string;
  nonnegative: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const errorId = useId();
  return (
    <>
      <input
        type="text"
        inputMode={nonnegative ? 'numeric' : 'text'}
        className="score-cell-input"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) onSubmit();
        }}
      />
      {error && (
        <span id={errorId} className="score-cell-error">
          {error}
        </span>
      )}
    </>
  );
}

function Scoreboard({
  open,
  onClose,
  game,
  migrated,
}: ScoreboardModalProps & { migrated?: ScoreboardState }) {
  const categories = game?.scoring?.categories;
  const winTarget = game?.scoring?.winTarget;
  const teamMode = game?.scoring?.unit === 'team';
  const playerCounts = teamMode
    ? [2]
    : (game?.scoring?.playerCounts ?? getScoreboardPlayerCounts(game?.players));

  // Only mounted after a click, so reading localStorage here cannot cause a hydration mismatch.
  const [{ state: saved, archived }] = useState(() =>
    loadScoreboard(game?.id, categories?.map((c) => c.key) ?? [], playerCounts, teamMode),
  );
  const initial = migrated ?? saved;
  const [numPlayers, setNumPlayers] = useState(initial.numPlayers);
  const [playerNames, setPlayerNames] = useState(initial.playerNames);
  const [rounds, setRounds] = useState(() =>
    initial.scores.map((points, index) => ({
      id: index,
      points,
      categories: initial.roundCategories?.[index] ?? null,
    })),
  );
  const [currentRound, setCurrentRound] = useState(initial.currentRound);
  const [currentCategoryRound, setCurrentCategoryRound] = useState(initial.currentCategoryRound);
  const [editing, setEditing] = useState<{
    index: number;
    points: string[];
    categories: RoundCategories | null;
  } | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saveStatus, setSaveStatus] = useState<ReturnType<typeof saveScoreboard> | 'recovered'>(
    'saved',
  );
  const nextRoundId = useRef(initial.scores.length);
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const editingIndex = editing?.index;
  const scores = useMemo(() => rounds.map((round) => round.points), [rounds]);

  const snapshot = useMemo<ScoreboardState>(
    () => ({
      numPlayers,
      playerNames,
      scores,
      roundCategories: categories ? rounds.map((round) => round.categories) : undefined,
      currentRound,
      currentCategoryRound,
    }),
    [categories, numPlayers, playerNames, scores, rounds, currentRound, currentCategoryRound],
  );

  useEffect(() => {
    setSaveStatus(saveScoreboard(game?.id, snapshot));
  }, [game?.id, snapshot]);

  const retrySave = () => {
    const status = saveScoreboard(game?.id, snapshot);
    setSaveStatus(status === 'saved' ? 'recovered' : status);
  };
  const saveFailed = saveStatus === 'quota-exceeded' || saveStatus === 'unavailable';

  useEffect(() => {
    if (editingIndex !== undefined) editorHeading.current?.focus();
    else if (editButton.current) {
      editButton.current.focus();
      editButton.current = null;
    }
  }, [editingIndex]);

  const totals = getScoreboardTotals(scores, numPlayers);
  const baseTotals = editing ? getScoreboardTotals(scores, numPlayers, editing.index) : totals;

  const outcome = getScoreboardOutcome(totals, winTarget);
  const formCategories = editing && !editing.categories ? undefined : categories;
  const categoryValues = editing?.categories ?? currentCategoryRound;
  const pointValues = editing?.points ?? currentRound;
  const minimumScore = categories ? 0 : game?.scoring?.minimumScore;
  const draftRows = formCategories
    ? formCategories.map(({ key, maxPerHand }) => ({
        values: categoryValues[key],
        minimum: 0,
        maxPerHand,
      }))
    : [{ values: pointValues, minimum: minimumScore }];
  const validation = showErrors ? validateScoreRound(draftRows, baseTotals) : null;
  const errors = validation?.kind === 'invalid' ? validation.errors : null;
  const roundName = categories ? 'mano' : 'turno';

  const defaultLabel = (i: number) => (teamMode ? `Squadra ${i + 1}` : `G${i + 1}`);
  const playerLabel = (i: number) => playerNames[i]?.trim() || defaultLabel(i);
  const emptyCategoryRound = (size: number) =>
    Object.fromEntries((categories ?? []).map(({ key }) => [key, emptyRow(size)]));

  const changePlayerCount = (count: number) => {
    if (count === numPlayers) return;
    const hasDraft = hasActiveScoreboardDraft(
      [currentRound, ...Object.values(currentCategoryRound)],
      numPlayers,
    );
    if (
      (scores.length > 0 || hasDraft) &&
      !window.confirm('Cambiare il numero di giocatori azzererà i punti e la bozza. Continuare?')
    )
      return;
    setNumPlayers(count);
    setPlayerNames(resizeTextRow(playerNames, count));
    setRounds([]);
    setCurrentRound(emptyRow(count));
    setCurrentCategoryRound(emptyCategoryRound(count));
    setShowErrors(false);
  };

  const updateCategory = (key: string, index: number, value: string) => {
    const row = [...categoryValues[key]];
    row[index] = value;
    const next = { ...categoryValues, [key]: row };
    if (editing) setEditing({ ...editing, categories: next });
    else setCurrentCategoryRound(next);
  };

  const updatePoints = (index: number, value: string) => {
    const next = [...pointValues];
    next[index] = value;
    if (editing) setEditing({ ...editing, points: next });
    else setCurrentRound(next);
  };

  const endEdit = () => {
    setEditing(null);
    setShowErrors(false);
  };

  const submitRound = () => {
    const result = validateScoreRound(draftRows, baseTotals);
    setShowErrors(result.kind === 'invalid' || (editing !== null && result.kind === 'empty'));
    if (result.kind !== 'valid') return;
    const round = { points: result.points, categories: formCategories ? categoryValues : null };
    if (editing) {
      setRounds((previous) =>
        previous.map((entry, index) => (index === editing.index ? { ...entry, ...round } : entry)),
      );
      endEdit();
      return;
    }
    if (categories) {
      setCurrentCategoryRound(emptyCategoryRound(numPlayers));
    } else {
      setCurrentRound(emptyRow(numPlayers));
    }
    const newRound = { id: nextRoundId.current++, ...round };
    setRounds((previous) => [...previous, newRound]);
  };

  const startEdit = (index: number, button: HTMLButtonElement) => {
    const round = rounds[index];
    editButton.current = button;
    setEditing({ index, points: round.points.map(String), categories: round.categories });
    setShowErrors(false);
  };

  const removeRound = (index: number) => {
    if (
      window.confirm(
        `Vuoi eliminare ${roundName === 'mano' ? 'la mano' : 'il turno'} ${index + 1}?`,
      )
    ) {
      setRounds((previous) => previous.filter((_, position) => position !== index));
    }
  };

  const reset = () => {
    if (window.confirm('Nuova partita? Azzererai punti e bozze. I nomi restano salvati.')) {
      setRounds([]);
      setCurrentRound(emptyRow(numPlayers));
      setCurrentCategoryRound(emptyCategoryRound(numPlayers));
      setShowErrors(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size={numPlayers > 4 ? 'lg' : 'md'} label="Segnapunti">
      <header className="sheet-head">
        <div className="sheet-deck">{game ? game.name : 'Strumenti'}</div>
        <h2 className="sheet-title">Segnapunti</h2>
        {teamMode ? (
          <p className="sheet-tagline">
            {game?.players[0]} giocatori in 2 coppie · Traguardo {winTarget} punti
          </p>
        ) : playerCounts.length === 1 ? (
          <p className="sheet-tagline">{numPlayers} giocatori</p>
        ) : (
          <div className="mazzi-tabs">
            {playerCounts.map((n) => (
              <button
                key={n}
                type="button"
                disabled={editing !== null}
                aria-pressed={numPlayers === n}
                className={`mazzi-tab ${numPlayers === n ? 'is-active' : ''}`}
                onClick={() => changePlayerCount(n)}
              >
                {n} Giocatori
              </button>
            ))}
          </div>
        )}
      </header>

      <section className="sheet-body">
        <div className={saveFailed || saveStatus === 'recovered' ? 'score-save-status' : undefined}>
          <div role="alert">
            {saveFailed && (
              <>
                <strong>Partita solo in memoria</strong>
                <p>
                  {saveStatus === 'quota-exceeded'
                    ? 'Lo spazio di archiviazione del browser è esaurito.'
                    : 'Il browser non ha potuto salvare la partita.'}{' '}
                  Le modifiche recenti si perdono se chiudi il segnapunti.
                </p>
              </>
            )}
          </div>
          {saveFailed && (
            <button type="button" className="chip" onClick={retrySave}>
              Riprova a salvare
            </button>
          )}
          <div role="status">{saveStatus === 'recovered' && 'Partita salvata'}</div>
        </div>
        {archived && <ArchivedScoreboard state={archived} categories={categories} />}
        <div role="status">
          {outcome.kind === 'tie' && (
            <div className="score-result-banner">Parità, giocate un’altra mano</div>
          )}
          {outcome.kind === 'winner' && (
            <div className="score-result-banner">
              🎉 {playerLabel(outcome.index)} ha vinto con {totals[outcome.index]} punti!
            </div>
          )}
        </div>
        <div role="alert">
          {errors && (
            <p className="score-cell-error">Correggi i punteggi indicati prima di salvare.</p>
          )}
          {editing && validation?.kind === 'empty' && (
            <p className="score-cell-error">Inserisci almeno un punteggio, anche zero.</p>
          )}
        </div>

        <div
          className={
            numPlayers > 2 ? 'score-table-scroll' : 'score-table-scroll score-table-compact'
          }
          role="region"
          aria-label={`Tabella punteggi per ${numPlayers} giocatori`}
          tabIndex={0}
        >
          <table
            aria-label="Punti della partita"
            className={`score-table ${numPlayers > 4 ? 'score-table-wide' : ''}`}
            style={{ width: '100%', textAlign: 'center', tableLayout: 'fixed' }}
          >
            <thead>
              <tr>
                <th style={{ width: '90px' }} />
                {Array.from({ length: numPlayers }).map((_, i) => (
                  <th key={i} style={{ textAlign: 'center' }}>
                    <input
                      type="text"
                      className="score-name-input"
                      value={playerNames[i]}
                      placeholder={defaultLabel(i)}
                      aria-label={`Nome ${teamMode ? 'squadra' : 'giocatore'} ${i + 1}`}
                      onChange={(e) => {
                        const next = [...playerNames];
                        next[i] = e.target.value;
                        setPlayerNames(next);
                      }}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds.map((round, index) => (
                <Fragment key={round.id}>
                  <tr>
                    <th scope="row" className="score-round-label">
                      {roundName} {index + 1}
                    </th>
                    {round.points.map((points, column) => (
                      <td key={column}>{points}</td>
                    ))}
                  </tr>
                  <tr>
                    <td colSpan={numPlayers + 1} className="score-history-actions">
                      <button
                        type="button"
                        className="chip"
                        aria-label={`Modifica ${roundName} ${index + 1}`}
                        disabled={editing !== null}
                        onClick={(event) => startEdit(index, event.currentTarget)}
                      >
                        Modifica
                      </button>
                      <button
                        type="button"
                        className="chip"
                        aria-label={`Elimina ${roundName} ${index + 1}`}
                        disabled={editing !== null}
                        onClick={() => removeRound(index)}
                      >
                        Elimina
                      </button>
                      {round.categories && categories && (
                        <details>
                          <summary>
                            Dettaglio {roundName} {index + 1}
                          </summary>
                          <ul>
                            {categories.map(({ key, label }) => (
                              <li key={key}>
                                {label} ·{' '}
                                {round.categories?.[key]
                                  .map(
                                    (value, column) =>
                                      `${playerLabel(column)} ${value.trim() || '0'}`,
                                  )
                                  .join(', ')}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </td>
                  </tr>
                </Fragment>
              ))}

              {editing && (
                <tr>
                  <td colSpan={numPlayers + 1}>
                    <h3 ref={editorHeading} tabIndex={-1}>
                      Modifica {roundName} {editing.index + 1}
                    </h3>
                    {categories && !formCategories && (
                      <p>Di questa mano sono disponibili solo i totali.</p>
                    )}
                  </td>
                </tr>
              )}
              {formCategories ? (
                formCategories.map((cat, rowIndex) => (
                  <tr key={cat.key}>
                    <td className="score-round-label">
                      <span>{cat.label}</span>
                      {cat.help && <small className="score-category-help">{cat.help}</small>}
                    </td>
                    {Array.from({ length: numPlayers }).map((_, i) => (
                      <td key={i}>
                        <ScoreInput
                          label={`${cat.label}, ${playerLabel(i)}`}
                          value={categoryValues[cat.key][i]}
                          error={errors?.[rowIndex]?.[i]}
                          nonnegative
                          onChange={(value) => updateCategory(cat.key, i, value)}
                          onSubmit={submitRound}
                        />
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="score-round-label">Punti</td>
                  {Array.from({ length: numPlayers }).map((_, i) => (
                    <td key={i}>
                      <ScoreInput
                        label={`Punti ${playerLabel(i)}`}
                        value={pointValues[i]}
                        error={errors?.[0]?.[i]}
                        nonnegative={(minimumScore ?? -1) >= 0}
                        onChange={(value) => updatePoints(i, value)}
                        onSubmit={submitRound}
                      />
                    </td>
                  ))}
                </tr>
              )}

              <tr style={{ fontWeight: '600', fontSize: '1.25em' }}>
                <th scope="row" className="score-round-label">
                  Totale
                </th>
                {totals.map((t, i) => (
                  <td
                    key={i}
                    style={{ paddingTop: '16px', borderTop: '2px solid var(--ink)' }}
                    className={
                      outcome.kind === 'winner' && i === outcome.index ? 'score-total-winner' : ''
                    }
                  >
                    {t}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '32px' }}>
          <button
            type="button"
            className="chip"
            disabled={saveFailed}
            onClick={editing ? endEdit : reset}
          >
            {editing ? 'Annulla modifica' : 'Nuova partita'}
          </button>
          <button
            type="button"
            className="chip"
            disabled={saveFailed}
            style={{ background: 'var(--ink)', color: 'var(--bg)', borderColor: 'var(--ink)' }}
            onClick={submitRound}
          >
            {editing ? 'Salva modifica' : `+ Aggiungi ${categories ? 'Mano' : 'Turno'}`}
          </button>
        </div>
      </section>
    </Modal>
  );
}
