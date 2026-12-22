import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TavoloVirtuale } from '@/components/GameComponents';
import { CatalogLink, RulesPageActions } from '@/components/RulesPageActions';
import { getGameRules, getGames } from '@/lib/data';
import { DECK_TO_TAB } from '@/lib/decks';
import { complexityDots, fmtDuration, fmtPlayers } from '@/lib/format';
import { SITE_URL } from '@/lib/site';
import type { Deck } from '@/types';

const deckImage = (deck: Deck) =>
  `/images/decks/${(DECK_TO_TAB[deck] ?? 'Latini').toLowerCase()}.webp`;

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return getGames().map((game) => ({ id: game.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const game = getGames().find((g) => g.id === id);

  if (!game) return {};

  const title = `Regole di ${game.name} — The Card Club`;
  const description = game.tagline;
  const url = `${SITE_URL}/regole/${game.id}`;
  const image = deckImage(game.deck);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: 'article',
      images: [{ url: image, width: 1024, height: 1024, alt: `Mazzo ${game.deck}` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export default async function RulesPage({ params }: PageProps) {
  const { id } = await params;
  const games = getGames();
  const game = games.find((g) => g.id === id);

  if (!game) notFound();

  const rules = await getGameRules(id);
  const relatedGames = game.related
    .map((relatedId) => games.find((g) => g.id === relatedId))
    .filter((g): g is (typeof games)[number] => g !== undefined);

  const isRed = game.suit === '♥' || game.suit === '♦';
  const preparationItems = rules
    ? [
        ['Mazzo e distribuzione', rules.setup],
        ['Obiettivo', rules.object],
        ['Varianti', rules.variants],
      ].filter(
        (item): item is [string, string] =>
          typeof item[1] === 'string' && item[1].trim().length > 0,
      )
    : [];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Game',
    name: game.name,
    description: game.tagline,
    url: `${SITE_URL}/regole/${game.id}`,
    image: `${SITE_URL}${deckImage(game.deck)}`,
    genre: 'Gioco di carte',
    numberOfPlayers: {
      '@type': 'QuantitativeValue',
      minValue: game.players[0],
      maxValue: game.players[1],
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="topbar">
        <CatalogLink gameId={game.id} className="logo">
          <span className="logo-mark">♠</span>
          <span className="logo-name">
            The <span className="logo-dot">Card</span> Club
          </span>
        </CatalogLink>
      </header>

      <main className="rules-page">
        <div className="rules-page-toolbar">
          <CatalogLink gameId={game.id} className="sheet-print">
            ← Catalogo
          </CatalogLink>
          <RulesPageActions game={game} />
        </div>

        <article className="sheet sheet-page" data-suit={isRed ? 'red' : 'black'}>
          <header className="sheet-head">
            <div className="sheet-deck">
              <span>{game.deck}</span>
            </div>
            <h1 className="sheet-title">{game.name}</h1>
            <p className="sheet-tagline">{game.tagline}</p>
            <dl className="sheet-meta">
              <div>
                <dt>Giocatori</dt>
                <dd>{fmtPlayers(game.players)}</dd>
              </div>
              <div>
                <dt>Durata</dt>
                <dd>{fmtDuration(game.minutes)}</dd>
              </div>
              <div>
                <dt>Difficoltà</dt>
                <dd>{complexityDots(game.complexity)}</dd>
              </div>
            </dl>
          </header>

          <TavoloVirtuale game={game} />

          {preparationItems.length > 0 && (
            <section className="sheet-preparation" aria-labelledby="sheet-preparation-title">
              <h2 id="sheet-preparation-title">Prima di iniziare</h2>
              <dl>
                {preparationItems.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {rules && rules.headings.filter((heading) => heading.level === 2).length > 0 && (
            <nav className="rules-index" aria-label="Indice delle regole">
              <span className="rules-index-label">Vai a</span>
              <ul>
                {rules.headings
                  .filter((heading) => heading.level === 2)
                  .map((heading) => (
                    <li key={heading.id}>
                      <a className="chip" href={`#${heading.id}`}>
                        {heading.title}
                      </a>
                    </li>
                  ))}
              </ul>
            </nav>
          )}

          {rules ? (
            <div
              className="sheet-body markdown-body"
              dangerouslySetInnerHTML={{ __html: rules.contentHtml }}
            />
          ) : (
            <div className="sheet-body sheet-empty">
              <p>Nessuna regola disponibile per questo gioco.</p>
            </div>
          )}

          {relatedGames.length > 0 && (
            <div className="sheet-related">
              <p className="sheet-related-label">Vedi anche</p>
              <div className="sheet-related-chips">
                {relatedGames.map((g) => (
                  <Link key={g.id} href={`/regole/${g.id}`} className="chip">
                    {g.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </article>
      </main>

      <footer className="footbar">
        <span>The Card Club</span>
        <span className="footbar-suits">♠ ♥ ♦ ♣</span>
      </footer>
    </>
  );
}
