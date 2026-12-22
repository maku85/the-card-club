import { useEffect, useRef, useState } from 'react';
import { normalizeSearchText } from '@/lib/search';
import type { GlossaryEntry } from '@/types';
import { Modal } from './Modal';

interface GlossarioModalProps {
  open: boolean;
  onClose: () => void;
  glossary: GlossaryEntry[];
}

export function GlossarioModal({ open, onClose, glossary }: GlossarioModalProps) {
  return (
    <Modal open={open} onClose={onClose} size="md" label="Glossario">
      <GlossaryContent glossary={glossary} />
    </Modal>
  );
}

export function GlossaryContent({
  glossary,
  focusSearch = false,
}: {
  glossary: GlossaryEntry[];
  focusSearch?: boolean;
}) {
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const needle = normalizeSearchText(query);
  const results = glossary.filter(({ term, defn }) =>
    [term, defn].some((value) => normalizeSearchText(value).includes(needle)),
  );

  useEffect(() => {
    if (focusSearch) search.current?.focus();
  }, [focusSearch]);

  return (
    <>
      <header className="sheet-head">
        <div className="sheet-deck">Lessico</div>
        <h2 className="sheet-title">Glossario</h2>
      </header>
      <label className="glossary-search">
        Cerca nel glossario
        <input
          ref={search}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <p className={results.length ? 'sr-only' : undefined} role="status">
        {results.length === 0 ? 'Nessun termine trovato.' : `${results.length} risultati`}
      </p>
      {results.length > 0 && (
        <dl className="glossary">
          {results.map(({ term, defn }) => (
            <div className="glossary-row" key={term}>
              <dt>{term}</dt>
              <dd>{defn}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
