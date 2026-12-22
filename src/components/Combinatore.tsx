import { useMemo, useState } from 'react';
import { complexityDots, fmtDuration, fmtPlayerCount } from '@/lib/format';
import { supportsPlayerCount } from '@/lib/players';
import type { Game } from '@/types';
import { Modal } from './Modal';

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
              label: `Prova con ${fmtPlayerCount(alternativePlayers)}`,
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
