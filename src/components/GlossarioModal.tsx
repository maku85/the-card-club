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
      <header className="sheet-head">
        <div className="sheet-deck">Lessico</div>
        <h2 className="sheet-title">Glossario</h2>
        <p className="sheet-tagline">I termini che tornano da un tavolo all'altro.</p>
      </header>
      <dl className="glossary">
        {glossary.map((g) => (
          <div className="glossary-row" key={g.term}>
            <dt>{g.term}</dt>
            <dd>{g.defn}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
