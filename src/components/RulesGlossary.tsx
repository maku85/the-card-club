'use client';

import { type MouseEvent, useMemo, useState } from 'react';
import glossary from '@/data/glossary.json';
import type { GlossaryEntry } from '@/types';
import { GlossaryContent } from './GlossarioModal';
import { Modal } from './Modal';

export function RulesGlossary({ html }: { html: string }) {
  const [entry, setEntry] = useState<GlossaryEntry | 'glossary' | null>(null);
  const markup = useMemo(() => ({ __html: html }), [html]);

  const showDefinition = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('button[data-glossary-term]');
    if (!button || !event.currentTarget.contains(button)) return;
    const entry = glossary[Number(button.dataset.glossaryTerm)];
    if (!entry) return;
    button.focus({ preventScroll: true });
    setEntry(entry);
  };

  return (
    <>
      <div
        className="sheet-body markdown-body"
        onClick={showDefinition}
        dangerouslySetInnerHTML={markup}
      />
      {entry && (
        <div className="rules-glossary-dialog">
          <Modal
            open
            onClose={() => setEntry(null)}
            size={entry === 'glossary' ? 'md' : 'sm'}
            label={entry === 'glossary' ? 'Glossario' : entry.term}
          >
            {entry === 'glossary' ? (
              <GlossaryContent glossary={glossary} focusSearch />
            ) : (
              <>
                <header className="sheet-head">
                  <h2 className="sheet-title">{entry.term}</h2>
                </header>
                <div className="sheet-body">
                  <p>{entry.defn}</p>
                  <button type="button" className="chip" onClick={() => setEntry('glossary')}>
                    Apri il glossario
                  </button>
                </div>
              </>
            )}
          </Modal>
        </div>
      )}
    </>
  );
}
