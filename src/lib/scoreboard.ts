export type RoundCategories = Record<string, string[]>;

export interface ScoreboardState {
  numPlayers: number;
  playerNames: string[];
  scores: number[][];
  roundCategories?: (RoundCategories | null)[];
  currentRound: string[];
  currentCategoryRound: Record<string, string[]>;
}

export function getScoreboardTotals(
  scores: number[][],
  numPlayers: number,
  excludedRound?: number,
): number[] {
  const totals = Array<number>(numPlayers).fill(0);
  scores.forEach((round, index) => {
    if (index === excludedRound) return;
    for (let column = 0; column < numPlayers; column++) {
      totals[column] += round[column] ?? 0;
    }
  });
  return totals;
}

export const emptyRow = (size: number): string[] => Array(size).fill('');

export function hasActiveScoreboardDraft(rows: string[][], numPlayers: number): boolean {
  return rows.some((row) => row.slice(0, numPlayers).some((value) => value.trim() !== ''));
}

interface ScoreDraftRow {
  values: string[];
  minimum?: number;
  maxPerHand?: number;
}

type ValidatedRound =
  | { kind: 'empty' }
  | { kind: 'invalid'; errors: (string | undefined)[][] }
  | { kind: 'valid'; points: number[] };

function parseIntegerScore(value: string): number | undefined {
  const text = value.trim();
  if (!/^[+-]?\d+$/.test(text)) return undefined;
  const points = Number(text);
  return Number.isSafeInteger(points) ? points : undefined;
}

export function validateScoreRound(rows: ScoreDraftRow[], totals: number[]): ValidatedRound {
  const numPlayers = totals.length;
  if (
    !hasActiveScoreboardDraft(
      rows.map(({ values }) => values),
      numPlayers,
    )
  ) {
    return { kind: 'empty' };
  }

  const points = Array<number>(numPlayers).fill(0);
  const errors = rows.map(({ values, minimum, maxPerHand }) => {
    const rowErrors: (string | undefined)[] = [];
    const awarded: number[] = [];
    let rowTotal = 0;
    for (let index = 0; index < numPlayers; index++) {
      const value = values[index]?.trim();
      if (!value) continue;

      const score = parseIntegerScore(value);
      if (score === undefined) {
        rowErrors[index] = 'Usa un numero intero.';
      } else if (maxPerHand === 1 && (score < 0 || score > 1)) {
        rowErrors[index] = 'Usa 0 o 1.';
      } else if (minimum !== undefined && score < minimum) {
        rowErrors[index] = `Usa un valore da ${minimum} in su.`;
      } else if (
        !Number.isSafeInteger(points[index] + score) ||
        !Number.isSafeInteger(points[index] + score + totals[index])
      ) {
        rowErrors[index] = 'Il totale è fuori intervallo.';
      } else {
        points[index] += score;
        rowTotal += score;
        if (score > 0) awarded.push(index);
      }
    }

    if (maxPerHand !== undefined && rowTotal > maxPerHand) {
      for (const index of awarded) {
        rowErrors[index] = 'Assegna il punto a uno solo.';
      }
    }
    return rowErrors;
  });
  return errors.some((row) => row.some(Boolean))
    ? { kind: 'invalid', errors }
    : { kind: 'valid', points };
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
  const scores = validScores ? (saved.scores as number[][]) : [];
  const savedDetails = saved.roundCategories;
  const roundCategories = Array.isArray(savedDetails)
    ? scores.map((round, index) => restoreRoundCategories(savedDetails[index], categoryKeys, round))
    : undefined;

  return {
    numPlayers,
    playerNames: resizeTextRow(saved.playerNames, numPlayers),
    scores,
    ...(roundCategories && { roundCategories }),
    currentRound: resizeTextRow(saved.currentRound, numPlayers),
    currentCategoryRound: Object.fromEntries(
      categoryKeys.map((key) => {
        return [key, resizeTextRow(saved.currentCategoryRound?.[key], numPlayers)];
      }),
    ),
  };
}

function restoreRoundCategories(
  detail: RoundCategories | null | undefined,
  categoryKeys: string[],
  scores: number[],
): RoundCategories | null {
  if (!detail || categoryKeys.length === 0 || Object.keys(detail).length !== categoryKeys.length) {
    return null;
  }
  const rows = categoryKeys.map((key) => detail[key]);
  if (rows.some((row) => !Array.isArray(row) || row.length !== scores.length)) return null;
  if (rows.some((row) => row.some((value) => typeof value !== 'string'))) return null;
  const result = validateScoreRound(
    rows.map((values) => ({ values })),
    scores.map(() => 0),
  );
  return result.kind === 'valid' && scores.every((score, index) => result.points[index] === score)
    ? detail
    : null;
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
        const values = entries.map(parseIntegerScore);
        const sum = values.reduce<number>((total, value) => total + (value ?? 0), 0);
        merged[index] =
          values.includes(undefined) || !Number.isSafeInteger(sum)
            ? entries.join(' + ')
            : String(sum);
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

export function saveScoreboard(
  gameId: string | undefined,
  state: ScoreboardState,
): 'saved' | 'quota-exceeded' | 'unavailable' {
  try {
    localStorage.setItem(storageKey(gameId, 2), JSON.stringify(state));
    return 'saved';
  } catch (error) {
    return error instanceof DOMException && error.name === 'QuotaExceededError'
      ? 'quota-exceeded'
      : 'unavailable';
  }
}
