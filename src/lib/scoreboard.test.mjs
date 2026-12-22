import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyRow,
  getLegacyTeamGroups,
  getScoreboardOutcome,
  loadLegacyTeamScoreboard,
  loadScoreboard,
  migrateTeamScoreboard,
  parseScoreboard,
  saveScoreboard,
} from './scoreboard.ts';

test('a team scoreboard opens with two columns and keeps the configured target', () => {
  for (const [game, target] of [
    ['scopone', 11],
    ['tressette', 21],
  ]) {
    assert.equal(loadScoreboard(game, [], 2, true).numPlayers, 2);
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
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => cache.get(key) ?? null,
      setItem: (key, value) => cache.set(key, value),
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });

  const pending = loadLegacyTeamScoreboard('scopone', ['scope'], 4);
  assert.deepEqual(pending, legacy);
  assert.equal(cache.size, 1);
  assert.deepEqual(loadLegacyTeamScoreboard('scopone', ['scope'], 4), legacy);

  const converted = migrateTeamScoreboard(pending, getLegacyTeamGroups(4, 2));
  assert.deepEqual(converted, {
    numPlayers: 2,
    playerNames: ['Ada / Cy', 'Bo / Di', '', ''],
    scores: [
      [4, 6],
      [6, 4],
    ],
    currentRound: ['3', '', '', ''],
    currentCategoryRound: { scope: ['0', '2', '', ''] },
  });
  saveScoreboard('scopone', converted, true);
  assert.equal(cache.get(v1), raw);
  assert.equal(loadLegacyTeamScoreboard('scopone', ['scope'], 4), null);
  assert.deepEqual(loadScoreboard('scopone', ['scope'], 2, true), converted);
});

test('old two-column scores convert directly and three columns can be grouped', () => {
  const old = parseScoreboard('{"numPlayers":2,"scores":[[10,12]]}', [], 4);
  const converted = migrateTeamScoreboard(old, getLegacyTeamGroups(2, 1));
  assert.deepEqual(converted.scores, [[10, 12]]);
  assert.deepEqual(converted.playerNames, emptyRow());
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
    playerNames: ['Ada', 'Bo', 'Cy', ''],
    scores: [
      [1, -2, 3],
      [0, 5, 1],
    ],
    currentRound: ['4', '', '', ''],
    currentCategoryRound: { carte: ['1', '', '', ''] },
  };
  assert.deepEqual(parseScoreboard(JSON.stringify(state), ['carte'], 2), state);
});

test('missing or corrupt data falls back to an empty game', () => {
  const empty = {
    numPlayers: 4,
    playerNames: emptyRow(),
    scores: [],
    currentRound: emptyRow(),
    currentCategoryRound: { carte: emptyRow() },
  };
  for (const raw of [null, '', 'null', '{', '[]', '"x"', '{"scores":[[1]],"numPlayers":9}']) {
    assert.deepEqual(parseScoreboard(raw, ['carte'], 4), empty, String(raw));
  }
});

test('rows that do not match the player count are dropped', () => {
  assert.deepEqual(parseScoreboard('{"numPlayers":2,"scores":[[1,2,3]]}', [], 2).scores, []);
});

test('categories added after the game was saved get an empty row', () => {
  const raw = JSON.stringify({ currentCategoryRound: { old: ['1', '', '', ''] } });
  assert.deepEqual(parseScoreboard(raw, ['carte'], 2).currentCategoryRound, { carte: emptyRow() });
});
