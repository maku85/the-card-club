import { Fragment, useEffect, useId, useMemo, useReducer, useRef, useState } from 'react';
import { fmtPlayerCount } from '@/lib/format';
import {
  createScoreboardMatch,
  getLegacyTeamGroups,
  getScoreboardOutcome,
  getScoreboardPlayerCounts,
  getScoreboardTotals,
  hasActiveScoreboardDraft,
  loadLegacyTeamScoreboard,
  loadScoreboard,
  migrateTeamScoreboard,
  type RoundCategories,
  reduceScoreboardMatch,
  type ScoreboardState,
  saveScoreboard,
  snapshotScoreboardMatch,
  updateScoreboardCell,
  validateScoreRound,
} from '@/lib/scoreboard';
import type { Game, ScoreCategory } from '@/types';
import { Modal } from './Modal';
import { PrimieraCalculator } from './PrimieraCalculator';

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
      <summary>Partita precedente · {fmtPlayerCount(state.numPlayers)}</summary>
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
  const [match, dispatch] = useReducer(
    reduceScoreboardMatch,
    migrated ?? saved,
    createScoreboardMatch,
  );
  const { numPlayers, playerNames, rounds, currentRound, currentCategoryRound } = match;
  const [editing, setEditing] = useState<{
    index: number;
    points: string[];
    categories: RoundCategories | null;
  } | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [primieraReset, setPrimieraReset] = useState(0);
  const [saveStatus, setSaveStatus] = useState<ReturnType<typeof saveScoreboard> | 'recovered'>(
    'saved',
  );
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const editingIndex = editing?.index;
  const snapshot = useMemo(
    () => snapshotScoreboardMatch(match, Boolean(categories)),
    [match, categories],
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

  const totals = getScoreboardTotals(snapshot.scores, numPlayers);
  const baseTotals = editing
    ? getScoreboardTotals(snapshot.scores, numPlayers, editing.index)
    : totals;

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
  const primieraVariant = game?.id === 'scopa' || game?.id === 'scopone' ? game.id : null;
  const changePlayerCount = (count: number) => {
    if (count === numPlayers) return;
    const hasDraft = hasActiveScoreboardDraft(
      [currentRound, ...Object.values(currentCategoryRound)],
      numPlayers,
    );
    if (
      (rounds.length > 0 || hasDraft) &&
      !window.confirm('Cambiare il numero di giocatori azzererà i punti e la bozza. Continuare?')
    )
      return;
    dispatch({ type: 'resize', count });
    setShowErrors(false);
  };

  const updateCategory = (key: string, index: number, value: string) => {
    if (editing) {
      const row = updateScoreboardCell(categoryValues[key], index, value);
      setEditing({ ...editing, categories: { ...categoryValues, [key]: row } });
    } else {
      dispatch({ type: 'draft-category', key, index, value });
    }
  };

  const updatePoints = (index: number, value: string) => {
    if (editing)
      setEditing({ ...editing, points: updateScoreboardCell(pointValues, index, value) });
    else dispatch({ type: 'draft-points', index, value });
  };

  const applyPrimiera = (values: string[]) => {
    if (editing?.categories) {
      setEditing({ ...editing, categories: { ...editing.categories, primiera: values } });
    } else {
      dispatch({ type: 'replace-category-draft', key: 'primiera', values });
    }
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
      dispatch({ type: 'edit-round', index: editing.index, round });
      endEdit();
      return;
    }
    dispatch({ type: 'add-round', round });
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
      dispatch({ type: 'remove-round', index });
    }
  };

  const reset = () => {
    if (window.confirm('Nuova partita? Azzererai punti e bozze. I nomi restano salvati.')) {
      dispatch({ type: 'reset' });
      setShowErrors(false);
      setPrimieraReset((version) => version + 1);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size={numPlayers > 4 ? 'lg' : 'md'} label="Segnapunti">
      <header className="sheet-head">
        <div className="sheet-deck">{game ? game.name : 'Strumenti'}</div>
        <h2 className="sheet-title">Segnapunti</h2>
        {teamMode ? (
          <p className="sheet-tagline">
            {game && fmtPlayerCount(game.players[0])} in 2 coppie · Traguardo {winTarget} punti
          </p>
        ) : playerCounts.length === 1 ? (
          <p className="sheet-tagline">{fmtPlayerCount(numPlayers)}</p>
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
                {fmtPlayerCount(n)}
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
        {primieraVariant && formCategories?.some(({ key }) => key === 'primiera') && (
          <PrimieraCalculator
            key={`${numPlayers}:${match.nextRoundId}:${editingIndex ?? 'bozza'}:${primieraReset}`}
            variant={primieraVariant}
            names={Array.from({ length: numPlayers }, (_, index) => playerLabel(index))}
            onApply={applyPrimiera}
          />
        )}
        <section
          className={
            numPlayers > 2 ? 'score-table-scroll' : 'score-table-scroll score-table-compact'
          }
          aria-label={`Tabella punteggi per ${fmtPlayerCount(numPlayers)}`}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need to scroll the table.
          tabIndex={0}
        >
          <table
            aria-label="Punti della partita"
            className={`score-table ${numPlayers > 4 ? 'score-table-wide' : ''}`}
          >
            <thead>
              <tr>
                <th className="score-name-header" />
                {Array.from({ length: numPlayers }).map((_, i) => (
                  <th key={i}>
                    <input
                      type="text"
                      className="score-name-input"
                      value={playerNames[i]}
                      placeholder={defaultLabel(i)}
                      aria-label={`Nome ${teamMode ? 'squadra' : 'giocatore'} ${i + 1}`}
                      onChange={(e) =>
                        dispatch({ type: 'rename-player', index: i, value: e.target.value })
                      }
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

              <tr className="score-total-row">
                <th scope="row" className="score-round-label">
                  Totale
                </th>
                {totals.map((t, i) => (
                  <td
                    key={i}
                    className={
                      outcome.kind === 'winner' && i === outcome.index
                        ? 'score-total-cell score-total-winner'
                        : 'score-total-cell'
                    }
                  >
                    {t}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>
        <div className="score-actions">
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
            className="chip score-submit"
            disabled={saveFailed}
            onClick={submitRound}
          >
            {editing ? 'Salva modifica' : `+ Aggiungi ${categories ? 'Mano' : 'Turno'}`}
          </button>
        </div>
      </section>
    </Modal>
  );
}
