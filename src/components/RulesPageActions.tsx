'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { ScoreboardModal } from '@/components/ScoreboardModal';
import { getCatalogReturnHref } from '@/lib/catalog-navigation';
import type { Game } from '@/types';

interface RulesPageActionsProps {
  game: Game;
}

export function CatalogLink({
  gameId,
  className,
  children,
}: {
  gameId: string;
  className: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [returnHref, setReturnHref] = useState<string | null>(null);

  useEffect(() => {
    setReturnHref(getCatalogReturnHref(gameId));
  }, [gameId]);

  return (
    <Link
      href={returnHref ?? '/'}
      className={className}
      aria-label="Torna al catalogo"
      onNavigate={(event) => {
        if (getCatalogReturnHref(gameId) === null) return;
        event.preventDefault();
        router.back();
      }}
    >
      {children}
    </Link>
  );
}

export function RulesPageActions({ game }: RulesPageActionsProps) {
  const gameName = game.name;
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<{ message: string; url?: string } | null>(
    null,
  );
  const showScoreboardButton = game.category !== 'Solitario';

  const printSheet = () => {
    window.print();
  };

  const shareSheet = async () => {
    if (sharing) return;

    const shareData = {
      title: `The Card Club: ${gameName}`,
      text: `Scopri le regole di ${gameName} su The Card Club!`,
      url: window.location.href,
    };
    const hasNativeShare = typeof navigator.share === 'function';
    setSharing(true);
    setShareFeedback(null);

    try {
      if (hasNativeShare) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareData.url);
        setShareFeedback({ message: 'Link copiato negli appunti.' });
      } else {
        setShareFeedback({
          message: 'Appunti non disponibili. Copia il link qui sotto.',
          url: shareData.url,
        });
      }
    } catch (error) {
      const errorName = error instanceof Error ? error.name : '';
      if (hasNativeShare && errorName === 'AbortError') {
        setShareFeedback({ message: 'Condivisione interrotta.' });
      } else {
        const blocked = errorName === 'NotAllowedError' || errorName === 'SecurityError';
        const action = hasNativeShare ? 'la condivisione' : 'la copia negli appunti';
        const message = blocked
          ? `Il browser ha bloccato ${action}.`
          : `Non è stato possibile completare ${action}.`;
        setShareFeedback({ message: `${message} Copia il link qui sotto.`, url: shareData.url });
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <button type="button" className="sheet-print" onClick={shareSheet} aria-disabled={sharing}>
        Condividi
      </button>
      <button type="button" className="sheet-print" onClick={printSheet} aria-label="Stampa">
        Stampa
      </button>
      {showScoreboardButton && (
        <button
          type="button"
          className="sheet-print"
          onClick={() => setShowScoreboard(true)}
          aria-label="Segnapunti"
        >
          Segnapunti
        </button>
      )}
      <div className={shareFeedback ? 'rules-share-feedback' : 'sr-only'}>
        <p role="status">{shareFeedback?.message}</p>
        {shareFeedback?.url && (
          <input
            type="text"
            className="rules-share-url"
            aria-label="Link da copiare"
            value={shareFeedback.url}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
        )}
      </div>
      {showScoreboard && (
        <ScoreboardModal
          open={showScoreboard}
          onClose={() => setShowScoreboard(false)}
          game={game}
        />
      )}
    </>
  );
}
