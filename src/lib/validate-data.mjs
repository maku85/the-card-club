import { readdirSync, readFileSync, statSync } from 'node:fs';
import matter from 'gray-matter';
import { DECK_TO_FAMILY, deckCoverPath } from './decks.mjs';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categories = ['Pesca', 'Prese', 'Rummy', 'Banco', 'Solitario', 'Party', 'Accuse', 'Scarto'];
const suits = ['coppe', 'denari', 'bastoni', 'spade'];
const faces = ['up', 'down'];
const isText = (value) => typeof value === 'string' && value.trim().length > 0;
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isInt = (value, min) => Number.isSafeInteger(value) && value >= min;
const isSlug = (value) => isText(value) && slugPattern.test(value);

function readJson(url) {
  try {
    return JSON.parse(readFileSync(url, 'utf8'));
  } catch (error) {
    throw new Error(`${url.pathname}: ${error.message}`, { cause: error });
  }
}

function validateTable(setup, check) {
  if (!check(isRecord(setup), 'tableSetup', 'specificare la preparazione del tavolo')) return;
  check(isInt(setup.hand, 0), 'tableSetup.hand', 'indicare un intero non negativo');
  check(typeof setup.deck === 'boolean', 'tableSetup.deck', 'indicare true o false');
  check(isText(setup.note), 'tableSetup.note', 'indicare una didascalia');
  if (setup.table !== undefined) {
    check(isInt(setup.table, 0), 'tableSetup.table', 'indicare un intero non negativo');
  }
  if (setup.handRows !== undefined) {
    check(isInt(setup.handRows, 1), 'tableSetup.handRows', 'indicare un intero positivo');
  }
  for (const field of ['handFace', 'deckTopFace']) {
    if (setup[field] !== undefined) {
      check(faces.includes(setup[field]), `tableSetup.${field}`, 'indicare up o down');
    }
  }
  if (setup.briscola !== undefined) {
    check(typeof setup.briscola === 'boolean', 'tableSetup.briscola', 'indicare true o false');
  }

  const layout = setup.tableLayout;
  if (layout === undefined) return;
  const field = 'tableSetup.tableLayout';
  if (layout?.kind === 'grid') {
    check(
      isInt(layout.columns, 1) && isInt(setup.table, 1) && setup.table % layout.columns === 0,
      `${field}.columns`,
      'indicare un numero positivo di colonne che divida il numero di carte sul tavolo',
    );
    check(faces.includes(layout.face), `${field}.face`, 'indicare up o down');
  } else if (layout?.kind === 'piles') {
    const piles = layout.cardsPerPile;
    check(
      Array.isArray(piles) && piles.length > 0 && piles.every((count) => isInt(count, 1)),
      `${field}.cardsPerPile`,
      'indicare almeno una pila con un numero positivo di carte',
    );
    check(faces.includes(layout.topFace), `${field}.topFace`, 'indicare up o down');
  } else {
    check(false, `${field}.kind`, 'indicare grid o piles');
  }
}

function validateScoring(scoring, players, check) {
  if (scoring === undefined) return;
  if (!check(isRecord(scoring), 'scoring', 'indicare un oggetto')) return;
  if (scoring.unit !== undefined) {
    check(['player', 'team'].includes(scoring.unit), 'scoring.unit', 'indicare player o team');
  }
  if (scoring.playerCounts !== undefined) {
    const counts = scoring.playerCounts;
    check(
      Array.isArray(counts) &&
        counts.length > 0 &&
        new Set(counts).size === counts.length &&
        counts.every(
          (count) => isInt(count, 1) && (!players || (count >= players[0] && count <= players[1])),
        ),
      'scoring.playerCounts',
      'indicare numeri di giocatori distinti e compresi nell’intervallo players',
    );
  }
  if (scoring.minimumScore !== undefined) {
    check(
      Number.isFinite(scoring.minimumScore),
      'scoring.minimumScore',
      'indicare un numero finito',
    );
  }
  if (scoring.winTarget !== undefined) {
    check(
      Number.isFinite(scoring.winTarget) && scoring.winTarget > 0,
      'scoring.winTarget',
      'indicare un numero positivo',
    );
  }
  if (scoring.categories === undefined) return;
  if (
    !check(
      Array.isArray(scoring.categories) && scoring.categories.length > 0,
      'scoring.categories',
      'indicare almeno una categoria',
    )
  )
    return;

  const keys = new Set();
  for (const [index, category] of scoring.categories.entries()) {
    const field = `scoring.categories[${index}]`;
    if (!check(isRecord(category), field, 'indicare un oggetto')) continue;
    check(
      isSlug(category.key) && !Object.hasOwn(Object.prototype, category.key),
      `${field}.key`,
      'indicare una chiave stabile in minuscolo, con lettere, numeri o trattini',
    );
    check(!keys.has(category.key), `${field}.key`, `chiave duplicata «${category.key}»`);
    keys.add(category.key);
    check(isText(category.label), `${field}.label`, 'indicare un’etichetta');
    if (category.help !== undefined) {
      check(isText(category.help), `${field}.help`, 'indicare un testo');
    }
    if (category.maxPerHand !== undefined) {
      check(isInt(category.maxPerHand, 1), `${field}.maxPerHand`, 'indicare un intero positivo');
    }
  }
}

export function validateData(root = new URL('../../', import.meta.url)) {
  const games = readJson(new URL('src/data/games.json', root));
  const mazzi = readJson(new URL('src/data/mazzi.json', root));
  const rules = new URL('src/data/rules/', root);
  const files = new Set(readdirSync(rules).filter((file) => file.endsWith('.md')));
  const ids = new Set();
  const errors = [];
  const checkFor = (name) => (valid, field, message) => {
    if (!valid) errors.push(`${name} — ${field}: ${message}`);
    return valid;
  };

  if (!Array.isArray(games) || games.length === 0) {
    throw new Error('games.json: il catalogo deve contenere almeno un gioco.');
  }

  for (const [index, game] of games.entries()) {
    const check = checkFor(game?.name || `games.json[${index}]`);
    if (!check(isRecord(game), 'gioco', 'indicare un oggetto')) continue;
    for (const field of ['name', 'suit', 'tagline']) {
      check(isText(game[field]), field, 'indicare un testo non vuoto');
    }
    if (check(isSlug(game.id), 'id', 'indicare uno slug valido')) {
      check(!ids.has(game.id), 'id', `ID duplicato «${game.id}»`);
      ids.add(game.id);
    }
    if (game.aliases !== undefined) {
      check(
        Array.isArray(game.aliases) && game.aliases.every(isText),
        'aliases',
        'indicare un elenco di nomi',
      );
    }
    check(
      categories.includes(game.category),
      'category',
      `categoria sconosciuta «${game.category}»`,
    );
    check(
      game.italianSuit === null || suits.includes(game.italianSuit),
      'italianSuit',
      'indicare un seme italiano o null',
    );
    check(typeof game.partnerships === 'boolean', 'partnerships', 'indicare true o false');
    check(isInt(game.minutes, 1), 'minutes', 'indicare una durata intera positiva');
    check([1, 2, 3].includes(game.complexity), 'complexity', 'indicare un valore da 1 a 3');
    const { players } = game;
    const validPlayers = check(
      Array.isArray(players) &&
        players.length === 2 &&
        players.every((count) => isInt(count, 1)) &&
        players[0] <= players[1],
      'players',
      'indicare due interi positivi in ordine crescente (minimo e massimo)',
    );

    if (
      check(
        isText(game.deck) && Object.hasOwn(DECK_TO_FAMILY, game.deck),
        'deck',
        `mazzo «${game.deck}» senza famiglia in DECK_FAMILIES`,
      )
    ) {
      const family = DECK_TO_FAMILY[game.deck];
      check(
        isRecord(mazzi) && Object.hasOwn(mazzi, family) && isRecord(mazzi[family]),
        'deck',
        `famiglia «${family}» senza scheda in mazzi.json`,
      );
      const cover = `public${deckCoverPath(family)}`;
      check(
        statSync(new URL(cover, root), { throwIfNoEntry: false })?.isFile(),
        'deck',
        `copertina mancante: ${cover}`,
      );
    }
    validateTable(game.tableSetup, check);
    validateScoring(game.scoring, validPlayers ? players : null, check);
  }

  for (const game of games) {
    if (!isRecord(game)) continue;
    const check = checkFor(game.name || game.id || 'games.json');
    if (check(Array.isArray(game.related), 'related', 'indicare un elenco di ID')) {
      for (const [index, id] of game.related.entries()) {
        check(ids.has(id), `related[${index}]`, `ID sconosciuto «${id}»`);
      }
    }
    if (!isSlug(game.id)) continue;
    const file = `${game.id}.md`;
    const field = `rules/${file}`;
    if (!check(files.has(file), field, 'regolamento mancante')) continue;
    try {
      const { data, content } = matter(readFileSync(new URL(file, rules), 'utf8'));
      check(data.id === game.id, `${field}.id`, `atteso «${game.id}», trovato «${data.id}»`);
      check(
        isText(data.title) &&
          (data.title === game.name ||
            (data.title.startsWith(`${game.name} (`) && data.title.endsWith(')'))),
        `${field}.title`,
        `atteso «${game.name}» con eventuale variante tra parentesi`,
      );
      check(isText(content), field, 'regolamento vuoto');
      for (const key of ['setup', 'object', 'variants', 'variant']) {
        if (data[key] !== undefined) {
          check(isText(data[key]), `${field}.${key}`, 'indicare un testo non vuoto');
        }
      }
      if (data.reviewed !== undefined) {
        const reviewed = data.reviewed;
        const validDate =
          reviewed instanceof Date
            ? Number.isFinite(reviewed.getTime())
            : typeof reviewed === 'string' &&
              /^\d{4}-\d{2}-\d{2}$/.test(reviewed) &&
              Number.isFinite(Date.parse(reviewed)) &&
              new Date(reviewed).toISOString().slice(0, 10) === reviewed;
        check(validDate, `${field}.reviewed`, 'indicare una data nel formato YYYY-MM-DD');
      }
    } catch (error) {
      check(false, field, error.message);
    }
  }

  for (const file of files) {
    checkFor(file)(ids.has(file.slice(0, -3)), 'id', 'nessun gioco corrispondente in games.json');
  }

  if (errors.length > 0) {
    throw new Error(
      `Dati del catalogo non validi:\n${errors.map((error) => `- ${error}`).join('\n')}`,
    );
  }
  return games;
}
