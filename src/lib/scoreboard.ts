export interface ScoreboardState {
  numPlayers: number;
  playerNames: string[];
  scores: number[][];
  currentRound: string[];
  currentCategoryRound: Record<string, string[]>;
}

export const emptyRow = (): string[] => Array(4).fill('');

type ScoreboardOutcome =
  { kind: 'in-progress' } | { kind: 'tie' } | { kind: 'winner'; index: number };

export function getScoreboardOutcome(totals: number[], winTarget?: number): ScoreboardOutcome {
  if (!winTarget) return { kind: 'in-progress' };

  const highest = Math.max(...totals);
  if (highest < winTarget) return { kind: 'in-progress' };

  const index = totals.indexOf(highest);
  if (totals.lastIndexOf(highest) !== index) return { kind: 'tie' };
  return { kind: 'winner', index };
}

const isRow = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === 'string');

/** Rebuilds a saved game; anything malformed (or from an older category set) falls back to empty. */
export function parseScoreboard(
  raw: string | null,
  categoryKeys: string[],
  defaultPlayers: number,
  teamMode = false,
): ScoreboardState {
  let saved: Partial<ScoreboardState> = {};
  try {
    saved = JSON.parse(raw ?? '{}') ?? {};
  } catch {}

  const numPlayers =
    !teamMode && [2, 3, 4].includes(saved.numPlayers as number)
      ? (saved.numPlayers as number)
      : defaultPlayers;
  const validScores =
    Array.isArray(saved.scores) &&
    saved.scores.every(
      (r) => Array.isArray(r) && r.length === numPlayers && r.every(Number.isFinite),
    );

  return {
    numPlayers,
    playerNames: isRow(saved.playerNames) ? saved.playerNames : emptyRow(),
    scores: validScores ? (saved.scores as number[][]) : [],
    currentRound: isRow(saved.currentRound) ? saved.currentRound : emptyRow(),
    currentCategoryRound: Object.fromEntries(
      categoryKeys.map((key) => {
        const row = saved.currentCategoryRound?.[key];
        return [key, isRow(row) ? row : emptyRow()];
      }),
    ),
  };
}

// One saved game per rules page, plus one for the generic scoreboard on the home page.
const storageKey = (gameId?: string, teamMode = false) =>
  `carte.scoreboard.v${teamMode ? 2 : 1}.${gameId ?? 'generic'}`;

function readScoreboard(gameId: string | undefined, teamMode = false): string | null {
  try {
    return localStorage.getItem(storageKey(gameId, teamMode));
  } catch {
    return null;
  }
}

export function loadScoreboard(
  gameId: string | undefined,
  categoryKeys: string[],
  defaultPlayers: number,
  teamMode = false,
): ScoreboardState {
  return parseScoreboard(readScoreboard(gameId, teamMode), categoryKeys, defaultPlayers, teamMode);
}

export function loadLegacyTeamScoreboard(
  gameId: string,
  categoryKeys: string[],
  defaultPlayers: number,
): ScoreboardState | null {
  if (readScoreboard(gameId, true) !== null) return null;

  const legacy = loadScoreboard(gameId, categoryKeys, defaultPlayers);
  const rows = [
    legacy.playerNames,
    legacy.currentRound,
    ...Object.values(legacy.currentCategoryRound),
  ];
  const hasDraftOrNames = rows.some((row) =>
    row.slice(0, legacy.numPlayers).some((value) => value.trim() !== ''),
  );
  return legacy.scores.length > 0 || hasDraftOrNames ? legacy : null;
}

export function getLegacyTeamGroups(numPlayers: number, partner: number) {
  if (numPlayers === 2) return [[0], [1]];
  const otherPlayers = Array.from({ length: numPlayers }, (_, index) => index).filter(
    (index) => index !== 0 && index !== partner,
  );
  return [[0, partner], otherPlayers];
}

export function migrateTeamScoreboard(
  legacy: ScoreboardState,
  groups: number[][],
): ScoreboardState {
  const mergeDraft = (row: string[]) => {
    const merged = emptyRow();
    groups.forEach((group, index) => {
      const entries = group.map((player) => row[player]).filter((value) => value !== '');
      if (entries.length === 1) merged[index] = entries[0];
      if (entries.length > 1) {
        merged[index] = String(entries.reduce((sum, value) => sum + (parseInt(value, 10) || 0), 0));
      }
    });
    return merged;
  };
  const playerNames = emptyRow();
  groups.forEach((group, index) => {
    playerNames[index] = group
      .map(
        (player) => legacy.playerNames[player].trim() || (group.length > 1 ? `G${player + 1}` : ''),
      )
      .join(' / ');
  });
  return {
    numPlayers: groups.length,
    playerNames,
    scores: legacy.scores.map((row) =>
      groups.map((group) => group.reduce((sum, i) => sum + row[i], 0)),
    ),
    currentRound: mergeDraft(legacy.currentRound),
    currentCategoryRound: Object.fromEntries(
      Object.entries(legacy.currentCategoryRound).map(([key, row]) => [key, mergeDraft(row)]),
    ),
  };
}

export function saveScoreboard(
  gameId: string | undefined,
  state: ScoreboardState,
  teamMode = false,
) {
  try {
    localStorage.setItem(storageKey(gameId, teamMode), JSON.stringify(state));
  } catch {}
}
