import assert from 'node:assert/strict';
import test from 'node:test';
import games from '../data/games.json' with { type: 'json' };
import {
  createScoreboardMatch,
  emptyRow,
  getLegacyTeamGroups,
  getScoreboardOutcome,
  getScoreboardPlayerCounts,
  getScoreboardTotals,
  hasActiveScoreboardDraft,
  loadLegacyTeamScoreboard,
  loadScoreboard,
  migrateTeamScoreboard,
  parseScoreboard,
  reduceScoreboardMatch,
  saveScoreboard,
  snapshotScoreboardMatch,
  validateScoreRound,
} from './scoreboard.ts';

test('adding, editing and removing rounds preserves history IDs and the unrelated draft', () => {
  const saved = {
    numPlayers: 2,
    playerNames: ['Ada', 'Luca'],
    scores: [[2, 1]],
    roundCategories: [null],
    currentRound: ['', ''],
    currentCategoryRound: { scope: ['2', ''] },
  };
  const initial = createScoreboardMatch(saved);
  assert.deepEqual(snapshotScoreboardMatch(initial, true), saved);

  const edited = reduceScoreboardMatch(initial, {
    type: 'edit-round',
    index: 0,
    round: { points: [1, 3], categories: null },
  });
  assert.equal(edited.rounds[0].id, initial.rounds[0].id);
  assert.deepEqual(edited.currentCategoryRound, { scope: ['2', ''] });

  const added = reduceScoreboardMatch(edited, {
    type: 'add-round',
    round: { points: [2, 0], categories: edited.currentCategoryRound },
  });
  const result = snapshotScoreboardMatch(added, true);
  assert.deepEqual(getScoreboardTotals(result.scores, 2), [3, 3]);
  assert.deepEqual(getScoreboardTotals(result.scores, 2, 0), [2, 0]);
  assert.deepEqual(result.currentCategoryRound, { scope: ['', ''] });
  assert.deepEqual(result.roundCategories, [null, { scope: ['2', ''] }]);

  const removed = reduceScoreboardMatch(added, { type: 'remove-round', index: 0 });
  assert.equal(removed.rounds[0].id, added.rounds[1].id);
  assert.deepEqual(snapshotScoreboardMatch(initial, true), saved);
});

test('resizing and resetting clear drafts and points while keeping names', () => {
  const initial = createScoreboardMatch({
    numPlayers: 2,
    playerNames: ['Ada', 'Luca'],
    scores: [[2, 1]],
    currentRound: ['3', ''],
    currentCategoryRound: { scope: ['', '1'] },
  });
  assert.equal(reduceScoreboardMatch(initial, { type: 'resize', count: 2 }), initial);
  const resized = reduceScoreboardMatch(initial, { type: 'resize', count: 3 });
  assert.deepEqual(resized.playerNames, ['Ada', 'Luca', '']);
  assert.deepEqual(resized.rounds, []);
  assert.deepEqual(resized.currentRound, ['', '', '']);
  assert.deepEqual(resized.currentCategoryRound, { scope: ['', '', ''] });

  const draft = reduceScoreboardMatch(resized, { type: 'draft-points', index: 2, value: '0' });
  const named = reduceScoreboardMatch(draft, { type: 'rename-player', index: 2, value: 'Leo' });
  assert.deepEqual(named.currentRound, ['', '', '0']);
  assert.deepEqual(reduceScoreboardMatch(named, { type: 'reset' }).playerNames, [
    'Ada',
    'Luca',
    'Leo',
  ]);
  assert.deepEqual(reduceScoreboardMatch(named, { type: 'reset' }).currentRound, ['', '', '']);
});

function mockStorage(t, cache, setItem = (key, value) => cache.set(key, value)) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => cache.get(key) ?? null,
      setItem,
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
}

test('a failed write preserves the previous save and the latest turn can be retried', (t) => {
  const key = 'carte.scoreboard.v2.generic';
  const previous = {
    numPlayers: 2,
    playerNames: ['Ada', 'Bo'],
    scores: [[2, 3]],
    currentRound: ['', ''],
    currentCategoryRound: {},
  };
  const latest = { ...previous, scores: [...previous.scores, [5, 1]] };
  const cache = new Map([[key, JSON.stringify(previous)]]);
  let writeError = new DOMException('Storage full', 'QuotaExceededError');
  mockStorage(t, cache, (storageKey, value) => {
    if (writeError) throw writeError;
    cache.set(storageKey, value);
  });

  assert.equal(saveScoreboard(undefined, latest), 'quota-exceeded');
  assert.deepEqual(loadScoreboard(undefined, [], [2]).state, previous);

  writeError = new DOMException('Storage blocked', 'SecurityError');
  assert.equal(saveScoreboard(undefined, latest), 'unavailable');
  assert.deepEqual(loadScoreboard(undefined, [], [2]).state, previous);

  writeError = null;
  assert.equal(saveScoreboard(undefined, latest), 'saved');
  assert.deepEqual(loadScoreboard(undefined, [], [2]).state, latest);
});

test('team game metadata matches the configured player range and target', () => {
  for (const [id, expectedTarget] of [
    ['scopone', 11],
    ['tressette', 21],
  ]) {
    const game = games.find((game) => game.id === id);
    assert.deepEqual(game.players, [4, 4]);
    assert.equal(game.partnerships, true);
    assert.equal(game.scoring.unit, 'team');
    const target = game.scoring.winTarget;
    assert.equal(target, expectedTarget);
    assert.equal(loadScoreboard(id, [], [2], true).state.numPlayers, 2);
    assert.deepEqual(getScoreboardOutcome([target - 1, target - 1], target), {
      kind: 'in-progress',
    });
    assert.deepEqual(getScoreboardOutcome([target - 1, target], target), {
      kind: 'winner',
      index: 1,
    });
  }
});

test('team conversion sums the chosen columns and preserves the original save', (t) => {
  const legacy = {
    numPlayers: 4,
    playerNames: ['Ada', 'Bo', 'Cy', 'Di'],
    scores: [
      [1, 2, 3, 4],
      [4, 3, 2, 1],
    ],
    currentRound: ['1', '', '2', ''],
    currentCategoryRound: { scope: ['', '', '0', '2'] },
  };
  const v1 = 'carte.scoreboard.v1.scopone';
  const raw = JSON.stringify(legacy);
  const cache = new Map([[v1, raw]]);
  mockStorage(t, cache);

  const pending = loadLegacyTeamScoreboard('scopone', ['scope']);
  assert.deepEqual(pending, legacy);
  assert.equal(cache.size, 1);
  assert.deepEqual(loadLegacyTeamScoreboard('scopone', ['scope']), legacy);

  const converted = migrateTeamScoreboard(pending, getLegacyTeamGroups(4, 2));
  assert.deepEqual(converted, {
    numPlayers: 2,
    playerNames: ['Ada / Cy', 'Bo / Di'],
    scores: [
      [4, 6],
      [6, 4],
    ],
    currentRound: ['3', ''],
    currentCategoryRound: { scope: ['0', '2'] },
  });
  saveScoreboard('scopone', converted);
  assert.equal(cache.get(v1), raw);
  assert.equal(loadLegacyTeamScoreboard('scopone', ['scope']), null);
  assert.deepEqual(loadScoreboard('scopone', ['scope'], [2], true).state, converted);
});

test('old two-column scores convert directly and three columns can be grouped', () => {
  const old = parseScoreboard('{"numPlayers":2,"scores":[[10,12]]}', [], [2, 3, 4]);
  const converted = migrateTeamScoreboard(old, getLegacyTeamGroups(2, 1));
  assert.deepEqual(converted.scores, [[10, 12]]);
  assert.deepEqual(converted.playerNames, emptyRow(2));
  assert.deepEqual(getLegacyTeamGroups(3, 2), [[0, 2], [1]]);
});

test('a tie for the lead at or above the target requires another round', () => {
  for (const totals of [
    [11, 11],
    [12, 12],
    [4, 12, 12, 11],
  ]) {
    assert.deepEqual(getScoreboardOutcome(totals, 11), { kind: 'tie' });
  }
});

test('the unique highest score at or above the target wins in any column', () => {
  assert.deepEqual(getScoreboardOutcome([11, 10], 11), { kind: 'winner', index: 0 });
  assert.deepEqual(getScoreboardOutcome([13, 12], 11), { kind: 'winner', index: 0 });
  assert.deepEqual(getScoreboardOutcome([12, 13], 11), { kind: 'winner', index: 1 });
  assert.deepEqual(getScoreboardOutcome([11, 11, 12], 11), { kind: 'winner', index: 2 });
});

test('no result is announced below the target or when there is no target', () => {
  assert.deepEqual(getScoreboardOutcome([10, 10], 11), { kind: 'in-progress' });
  assert.deepEqual(getScoreboardOutcome([12, 11]), { kind: 'in-progress' });
});

test('a saved game survives the round trip', () => {
  const state = {
    numPlayers: 3,
    playerNames: ['Ada', 'Bo', 'Cy'],
    scores: [
      [1, -2, 3],
      [0, 5, 1],
    ],
    currentRound: ['4', '', ''],
    currentCategoryRound: { carte: ['1', '', ''] },
  };
  assert.deepEqual(parseScoreboard(JSON.stringify(state), ['carte'], [2, 3, 4]), state);
});

test('new category details survive reload alongside hands saved with totals only', () => {
  const keys = ['carte', 'scope'];
  const stored = JSON.stringify({
    numPlayers: 2,
    scores: [
      [2, 1],
      [1, 3],
      [4, 0],
    ],
    roundCategories: [
      null,
      { carte: ['1', ''], scope: ['0', '3'] },
      { carte: ['1', ''], scope: ['2', ''] },
    ],
  });
  const restored = parseScoreboard(stored, keys, [2]);
  assert.deepEqual(restored.scores, [
    [2, 1],
    [1, 3],
    [4, 0],
  ]);
  assert.deepEqual(restored.roundCategories, [null, { carte: ['1', ''], scope: ['0', '3'] }, null]);
  assert.deepEqual(parseScoreboard(stored, ['scope'], [2]).roundCategories, [null, null, null]);
});

test('correcting the decisive hand removes the winner without adding the old points twice', () => {
  const scores = [
    [7, 5],
    [4, 2],
  ];
  assert.deepEqual(getScoreboardOutcome(getScoreboardTotals(scores, 2), 11), {
    kind: 'winner',
    index: 0,
  });
  const remaining = getScoreboardTotals(scores, 2, 1);
  const replacement = validateScoreRound([{ values: ['3', '2'] }], remaining);
  assert.deepEqual(replacement, { kind: 'valid', points: [3, 2] });
  assert.deepEqual(
    getScoreboardOutcome(getScoreboardTotals([scores[0], replacement.points], 2), 11),
    {
      kind: 'in-progress',
    },
  );
});

test('missing or corrupt data falls back to an empty game', () => {
  const empty = {
    numPlayers: 4,
    playerNames: emptyRow(4),
    scores: [],
    currentRound: emptyRow(4),
    currentCategoryRound: { carte: emptyRow(4) },
  };
  for (const raw of [null, '', 'null', '{', '[]', '"x"', '{"scores":[[1]],"numPlayers":9}']) {
    assert.deepEqual(parseScoreboard(raw, ['carte'], [4]), empty, String(raw));
  }
});

test('rows that do not match the player count are dropped', () => {
  assert.deepEqual(parseScoreboard('{"numPlayers":2,"scores":[[1,2,3]]}', [], [2]).scores, []);
});

test('categories added after the game was saved get an empty row', () => {
  const raw = JSON.stringify({ currentCategoryRound: { old: ['1', '', '', ''] } });
  assert.deepEqual(parseScoreboard(raw, ['carte'], [2, 3, 4]).currentCategoryRound, {
    carte: emptyRow(2),
  });
});

test('fixed and variable games only offer supported player counts', () => {
  assert.deepEqual(getScoreboardPlayerCounts([5, 5]), [5]);
  assert.deepEqual(getScoreboardPlayerCounts([4, 6]), [4, 5, 6]);
  assert.deepEqual(getScoreboardPlayerCounts([2, 10]), [2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(getScoreboardPlayerCounts(), [2, 3, 4]);
});

test('a five-player game restores every name, score and draft cell', (t) => {
  mockStorage(t, new Map());
  const game = games.find(({ id }) => id === 'briscola-chiamata');
  const playerCounts = getScoreboardPlayerCounts(game.players);
  assert.deepEqual(playerCounts, [5]);
  const state = {
    numPlayers: 5,
    playerNames: ['Ada', 'Bo', 'Cy', 'Di', 'Eva'],
    scores: [[1, 2, 3, 4, 5]],
    currentRound: ['', '', '', '', '7'],
    currentCategoryRound: { scope: ['', '', '', '', '1'] },
  };
  saveScoreboard(game.id, state);
  assert.deepEqual(loadScoreboard(game.id, ['scope'], playerCounts), { state, archived: null });
});

test('only active columns make a draft count as a round, including an explicit zero', () => {
  const hiddenScore = ['', '', '', '7'];
  assert.equal(hasActiveScoreboardDraft([hiddenScore], 4), true);
  assert.equal(hasActiveScoreboardDraft([hiddenScore], 2), false);
  assert.equal(hasActiveScoreboardDraft([emptyRow(2), hiddenScore], 2), false);
  assert.equal(hasActiveScoreboardDraft([hiddenScore, ['', '0']], 2), true);
});

test('score validation rejects partial numbers and preserves signed integers and zero', () => {
  for (const value of ['1.5', '1e2', '3,5', '2abc', '0x10', '9007199254740992']) {
    const result = validateScoreRound([{ values: [value, ''] }], [0, 0]);
    assert.equal(result.kind, 'invalid', value);
    assert.match(result.errors[0][0], /numero intero/, value);
  }
  assert.deepEqual(validateScoreRound([{ values: ['', '  ', '7'] }], [0, 0]), { kind: 'empty' });
  assert.deepEqual(validateScoreRound([{ values: ['0', ''] }], [0, 0]), {
    kind: 'valid',
    points: [0, 0],
  });
  assert.deepEqual(validateScoreRound([{ values: [' -3 ', '+5'] }], [0, 0]), {
    kind: 'valid',
    points: [-3, 5],
  });
});

test('single-point categories cannot award a point twice, while scope can exceed one', () => {
  const duplicate = validateScoreRound([{ values: ['1', '1'], minimum: 0, maxPerHand: 1 }], [0, 0]);
  assert.deepEqual(duplicate, {
    kind: 'invalid',
    errors: [['Assegna il punto a uno solo.', 'Assegna il punto a uno solo.']],
  });
  const tooMany = validateScoreRound([{ values: ['2', ''], minimum: 0, maxPerHand: 1 }], [0, 0]);
  assert.equal(tooMany.errors[0][0], 'Usa 0 o 1.');
  assert.deepEqual(
    validateScoreRound(
      [
        { values: ['1', ''], minimum: 0, maxPerHand: 1 },
        { values: ['2', '3'], minimum: 0 },
      ],
      [0, 0],
    ),
    { kind: 'valid', points: [3, 3] },
  );
});

test('nonnegative modes reject penalties and the total must remain an exact integer', () => {
  assert.equal(validateScoreRound([{ values: ['-1'], minimum: 0 }], [0]).kind, 'invalid');
  assert.equal(validateScoreRound([{ values: ['1'] }], [Number.MAX_SAFE_INTEGER]).kind, 'invalid');
});

test('v1 scores migrate when compatible and remain readable when the count is unsupported', (t) => {
  const raw = JSON.stringify({
    numPlayers: 3,
    playerNames: ['Ada', 'Bo', 'Cy', ''],
    scores: [[1, 2, 3]],
    currentRound: ['', '4', '', ''],
  });
  const oldKey = 'carte.scoreboard.v1.briscola-chiamata';
  const cache = new Map([
    [oldKey, raw],
    ['carte.scoreboard.v1.generic', raw],
  ]);
  mockStorage(t, cache);
  const old = loadScoreboard(undefined, [], [2, 3, 4]);
  assert.deepEqual(old.state.playerNames, ['Ada', 'Bo', 'Cy']);
  assert.deepEqual(old.state.scores, [[1, 2, 3]]);
  assert.equal(old.archived, null);

  const loaded = loadScoreboard('briscola-chiamata', [], [5]);
  assert.equal(loaded.state.numPlayers, 5);
  assert.deepEqual(loaded.state.scores, []);
  assert.deepEqual(loaded.archived, old.state);
  saveScoreboard('briscola-chiamata', loaded.state);
  assert.equal(cache.get(oldKey), raw);
  assert.deepEqual(loadScoreboard('briscola-chiamata', [], [5]).archived, old.state);
});
