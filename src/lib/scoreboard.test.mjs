import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyRow, getScoreboardOutcome, parseScoreboard } from './scoreboard.ts';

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
