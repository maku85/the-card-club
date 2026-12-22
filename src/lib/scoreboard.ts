export interface ScoreboardState {
  numPlayers: number;
  playerNames: string[];
  scores: number[][];
  currentRound: string[];
  currentCategoryRound: Record<string, string[]>;
}

export const emptyRow = (size: number): string[] => Array(size).fill('');

export function hasActiveScoreboardDraft(rows: string[][], numPlayers: number): boolean {
  return rows.some((row) => row.slice(0, numPlayers).some((value) => value !== ''));
}

const genericPlayerCounts = [2, 3, 4];

export function getScoreboardPlayerCounts(range?: [number, number]): number[] {
  if (!range) return genericPlayerCounts;
  const [min, max] = range;
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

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

export function resizeTextRow(row: unknown, size: number): string[] {
  return Array.from({ length: size }, (_, index) =>
    Array.isArray(row) && typeof row[index] === 'string' ? row[index] : '',
  );
}

/** Rebuilds a saved game; anything malformed (or from an older category set) falls back to empty. */
export function parseScoreboard(
  raw: string | null,
  categoryKeys: string[],
  playerCounts: number[],
): ScoreboardState {
  let saved: Partial<ScoreboardState> = {};
  try {
    saved = JSON.parse(raw ?? '{}') ?? {};
  } catch {}

  const numPlayers = playerCounts.find((count) => count === saved.numPlayers) ?? playerCounts[0];
  const validScores =
    Array.isArray(saved.scores) &&
    saved.scores.every(
      (r) => Array.isArray(r) && r.length === numPlayers && r.every(Number.isFinite),
    );

  return {
    numPlayers,
    playerNames: resizeTextRow(saved.playerNames, numPlayers),
    scores: validScores ? (saved.scores as number[][]) : [],
    currentRound: resizeTextRow(saved.currentRound, numPlayers),
    currentCategoryRound: Object.fromEntries(
      categoryKeys.map((key) => {
        return [key, resizeTextRow(saved.currentCategoryRound?.[key], numPlayers)];
      }),
    ),
  };
}

// One saved game per rules page, plus one for the generic scoreboard on the home page.
const storageKey = (gameId: string | undefined, version: 1 | 2) =>
  `carte.scoreboard.v${version}.${gameId ?? 'generic'}`;

function readScoreboard(gameId: string | undefined, version: 1 | 2): string | null {
  try {
    return localStorage.getItem(storageKey(gameId, version));
  } catch {
    return null;
  }
}

function loadLegacyScoreboard(
  gameId: string | undefined,
  categoryKeys: string[],
): ScoreboardState | null {
  const legacy = parseScoreboard(readScoreboard(gameId, 1), categoryKeys, genericPlayerCounts);
  const rows = [
    legacy.playerNames,
    legacy.currentRound,
    ...Object.values(legacy.currentCategoryRound),
  ];
  const hasDraftOrNames = rows.some((row) => row.some((value) => value.trim() !== ''));
  return legacy.scores.length > 0 || hasDraftOrNames ? legacy : null;
}

export function loadLegacyTeamScoreboard(gameId: string, categoryKeys: string[]) {
  return readScoreboard(gameId, 2) === null ? loadLegacyScoreboard(gameId, categoryKeys) : null;
}

export function loadScoreboard(
  gameId: string | undefined,
  categoryKeys: string[],
  playerCounts: number[],
  teamMode = false,
): { state: ScoreboardState; archived: ScoreboardState | null } {
  const raw = readScoreboard(gameId, 2);
  const legacy = teamMode ? null : loadLegacyScoreboard(gameId, categoryKeys);
  const compatible = legacy && playerCounts.includes(legacy.numPlayers);
  return {
    state: raw === null && compatible ? legacy : parseScoreboard(raw, categoryKeys, playerCounts),
    archived: compatible ? null : legacy,
  };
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
    const merged = emptyRow(groups.length);
    groups.forEach((group, index) => {
      const entries = group.map((player) => row[player]).filter((value) => value !== '');
      if (entries.length === 1) merged[index] = entries[0];
      if (entries.length > 1) {
        merged[index] = String(entries.reduce((sum, value) => sum + (parseInt(value, 10) || 0), 0));
      }
    });
    return merged;
  };
  const playerNames = emptyRow(groups.length);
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

export function saveScoreboard(gameId: string | undefined, state: ScoreboardState) {
  try {
    localStorage.setItem(storageKey(gameId, 2), JSON.stringify(state));
  } catch {}
}
