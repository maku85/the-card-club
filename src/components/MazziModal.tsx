import Image from 'next/image';
import type React from 'react';
import { useState } from 'react';
import {
  DECK_FAMILIES,
  DECK_FAMILY_IDS,
  DECK_HISTORY,
  DECK_TO_FAMILY,
  deckCoverPath,
} from '@/lib/decks.mjs';
import { fmtDuration, fmtPlayersLabel } from '@/lib/format';
import { normalizeSearchText } from '@/lib/search';
import type { Game, MazziData } from '@/types';
import { Modal } from './Modal';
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

const MAZZI_TABS = [
  ...DECK_FAMILY_IDS.map((id) => ({ id, label: DECK_FAMILIES[id].label })),
  DECK_HISTORY,
];

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

interface MazziModalProps {
  open: boolean;
  onClose: () => void;
  onPickGame: (game: Game) => void;
  games: Game[];
  mazzi: MazziData;
}

export function MazziModal({ open, onClose, onPickGame, games, mazzi }: MazziModalProps) {
  const [tab, setTab] = useState<keyof MazziData>(MAZZI_TABS[0].id);
  const m = mazzi[tab];
  const linkedGames =
    tab === DECK_HISTORY.id ? [] : games.filter((game) => DECK_TO_FAMILY[game.deck] === tab);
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
          {MAZZI_TABS.map(({ id, label }) => (
            <button
              type="button"
              key={id}
              aria-pressed={id === tab}
              className={`mazzi-tab ${id === tab ? 'is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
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
            src={deckCoverPath(tab)}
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
                    {fmtDuration(g.minutes)} · {fmtPlayersLabel(g.players)}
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
