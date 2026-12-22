'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { ScoreboardModal } from '@/components/Modals';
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
  const showScoreboardButton = game.category !== 'Solitario';

  const printSheet = () => {
    document.body.classList.add('print-rules');
    window.print();
    setTimeout(() => document.body.classList.remove('print-rules'), 500);
  };

  const shareSheet = async () => {
    const shareData = {
      title: `The Card Club: ${gameName}`,
      text: `Scopri le regole di ${gameName} su The Card Club!`,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
        alert('Link copiato negli appunti!');
      }
    } catch (err) {
      console.error('Error sharing', err);
    }
  };

  return (
    <>
      <button type="button" className="sheet-print" onClick={shareSheet} aria-label="Condividi">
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
