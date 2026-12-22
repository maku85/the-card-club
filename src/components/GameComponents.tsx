'use client';

import Link from 'next/link';
import type React from 'react';
import { DECK_TO_FAMILY } from '@/lib/decks.mjs';
import { complexityDots, fmtDuration, fmtPlayers } from '@/lib/format';
import type { CardFace, Game } from '@/types';

function MiniCards({
  count,
  face,
  topFace = face,
}: {
  count: number;
  face: CardFace;
  topFace?: CardFace;
}) {
  return Array.from({ length: count }, (_, i) => (
    <div
      key={i}
      className={`mini-card mini-card-${i === count - 1 ? topFace : face}`}
      style={{ animationDelay: `${0.05 + i * 0.06}s` }}
    />
  ));
}

export function TavoloVirtuale({ game }: { game: Game }) {
  const setup = game.tableSetup;
  const layout = setup.tableLayout;
  const tableCards = setup.table ?? 0;
  const handRows = setup.handRows ?? 1;
  const separateStock = Boolean(layout) || handRows > 1;

  return (
    <figure className="tavolo">
      <div
        className={`tavolo-felt${separateStock ? ' tavolo-felt-with-stock-row' : ''}`}
        aria-hidden="true"
      >
        {(setup.deck || setup.briscola) && (
          <div className="tavolo-stock">
            {setup.briscola && <div className="tavolo-briscola" />}
            {setup.deck && (
              <div className="tavolo-deck">
                <span />
                <span />
                <span className={setup.deckTopFace === 'up' ? 'tavolo-deck-face-up' : undefined} />
              </div>
            )}
          </div>
        )}
        {layout?.kind === 'piles' ? (
          <div
            className="tavolo-piles"
            style={{
              gridTemplateColumns: `repeat(${layout.cardsPerPile.length}, minmax(0, 28px))`,
            }}
          >
            {layout.cardsPerPile.map((count, i) => (
              <div key={i} className="tavolo-pile">
                <MiniCards count={count} face="down" topFace={layout.topFace} />
              </div>
            ))}
          </div>
        ) : tableCards > 0 ? (
          <div
            className={layout ? 'tavolo-grid' : 'tavolo-table'}
            style={layout ? { gridTemplateColumns: `repeat(${layout.columns}, 28px)` } : undefined}
          >
            <MiniCards count={tableCards} face={layout?.face ?? 'up'} />
          </div>
        ) : null}
        {setup.hand > 0 &&
          Array.from({ length: handRows }, (_, i) => (
            <div key={i} className="tavolo-hand">
              <MiniCards count={Math.min(setup.hand, 13)} face={setup.handFace ?? 'down'} />
            </div>
          ))}
      </div>
      <figcaption className="tavolo-caption">Schema indicativo · {setup.note}</figcaption>
    </figure>
  );
}

interface MetaItemProps {
  icon: React.ReactNode;
  value: string;
  label: string;
  spokenValue?: string;
  note?: string;
}

function MetaItem({ icon, value, label, spokenValue, note }: MetaItemProps) {
  return (
    <div title={label}>
      {icon}
      <span aria-hidden={spokenValue ? true : undefined}>{value}</span>
      {spokenValue && <span className="sr-only">{spokenValue}</span>}
      {note && <span className="card-partnership">{note}</span>}
    </div>
  );
}

interface GameCardProps {
  game: Game;
  isFav: boolean;
  onToggleFav: (id: string) => void;
  onOpen?: () => void;
}

export function GameCard({ game, isFav, onToggleFav, onOpen }: GameCardProps) {
  return (
    <article
      className={`card ${isFav ? 'is-fav' : ''}`}
      data-category={game.category}
      data-deck={game.deck}
      data-deck-family={DECK_TO_FAMILY[game.deck]}
    >
      <Link
        id={`catalog-card-${game.id}`}
        href={`/regole/${game.id}`}
        onNavigate={onOpen}
        className="card-link"
        aria-label={`Regole di ${game.name}`}
      />
      <button
        type="button"
        className="card-fav"
        onClick={() => onToggleFav(game.id)}
        aria-label={
          isFav ? `Rimuovi ${game.name} dai preferiti` : `Aggiungi ${game.name} ai preferiti`
        }
        aria-pressed={isFav}
      >
        {isFav ? '★' : '☆'}
      </button>

      <div className="card-body">
        <div className="card-deck">
          {game.deck} · {game.category}
        </div>
        <h3 className="card-name">{game.name}</h3>
        <p className="card-tagline">{game.tagline}</p>
      </div>

      <div className="card-meta">
        <MetaItem
          icon={
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          }
          label="Giocatori"
          value={`${fmtPlayers(game.players)}${game.partnerships ? ' ⇌' : ''}`}
          note={game.partnerships ? 'a coppie' : undefined}
        />
        <MetaItem
          icon={
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          }
          label="Durata"
          value={fmtDuration(game.minutes)}
        />
        <MetaItem
          icon={
            <svg
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.54Z"></path>
              <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.54Z"></path>
            </svg>
          }
          label={`Difficoltà ${game.complexity} su 3`}
          value={complexityDots(game.complexity)}
          spokenValue={`Difficoltà ${game.complexity} su 3`}
        />
      </div>
    </article>
  );
}

export function DeckBackCard({ onPick }: { onPick: () => void }) {
  return (
    <button
      type="button"
      className="card card-deckback"
      onClick={onPick}
      aria-label="Pesca tra i risultati"
    >
      <div className="deckback-ornament">
        <div className="deckback-grid">
          {Array.from({ length: 7 * 5 }).map((_, i) => (
            <span key={i}>◆</span>
          ))}
        </div>
      </div>
      <div className="deckback-label">
        <span className="deckback-cta">Pesca</span>
        <span className="deckback-sub">a caso</span>
      </div>
    </button>
  );
}

interface ChipOption {
  label: string;
  value?: string | number;
  /** Spoken instead of `label` when the label is symbolic (e.g. ●●○). */
  srLabel?: string;
}

interface ChipGroupPropsMulti {
  label: string;
  options: ChipOption[];
  value: string[];
  onChange: (v: string[]) => void;
  multi: true;
}

interface ChipGroupPropsSingle {
  label: string;
  options: ChipOption[];
  value: string | number | null;
  onChange: (v: string | number | null) => void;
  multi?: false;
}

type ChipGroupProps = ChipGroupPropsMulti | ChipGroupPropsSingle;

export function ChipGroup(props: ChipGroupProps) {
  const { label, options, multi } = props;

  const isActive = (v: string | number) => {
    if (multi) return (props.value as string[]).includes(v as string);
    return props.value === v;
  };

  const toggle = (v: string | number) => {
    if (multi) {
      const cur = props.value as string[];
      const sv = v as string;
      props.onChange(cur.includes(sv) ? cur.filter((x) => x !== sv) : [...cur, sv]);
    } else {
      (props as ChipGroupPropsSingle).onChange(props.value === v ? null : v);
    }
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: fieldset brings default border/padding and flex quirks
    <div className="chip-group" role="group" aria-label={label}>
      <span className="chip-label">{label}</span>
      <div className="chips">
        {options.map((opt) => (
          <button
            type="button"
            key={opt.value ?? opt.label}
            aria-pressed={isActive(opt.value ?? opt.label)}
            className={`chip ${isActive(opt.value ?? opt.label) ? 'is-active' : ''}`}
            onClick={() => toggle(opt.value ?? opt.label)}
            data-value={String(opt.value ?? opt.label)}
          >
            {opt.srLabel ? (
              <>
                <span aria-hidden="true">{opt.label}</span>
                <span className="sr-only">{opt.srLabel}</span>
              </>
            ) : (
              opt.label
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
