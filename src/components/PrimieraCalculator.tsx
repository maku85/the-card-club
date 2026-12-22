import { useRef, useState } from 'react';
import {
  calculatePrimiera,
  PRIMIERA_CARDS,
  PRIMIERA_SUITS,
  type PrimieraSelection,
  type PrimieraVariant,
} from '@/lib/primiera';

export function PrimieraCalculator({
  variant,
  names,
  onApply,
}: {
  variant: PrimieraVariant;
  names: string[];
  onApply: (points: string[]) => void;
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const emptySelections = () => names.map(() => PRIMIERA_SUITS.map(() => '' as PrimieraSelection));
  const [selections, setSelections] = useState(emptySelections);
  const [applied, setApplied] = useState(false);
  const result = calculatePrimiera(variant, selections);
  const canApply = result.kind !== 'duplicate' && result.kind !== 'incomplete';

  const confirm = () => {
    if (!canApply) return;
    onApply(
      names.map((_, index) => (result.kind === 'winner' && result.winner === index ? '1' : '0')),
    );
    setApplied(true);
    if (disclosure.current) disclosure.current.open = false;
    summary.current?.focus();
  };

  return (
    <div className="primiera-calculator">
      <details
        ref={disclosure}
        onToggle={(event) => {
          if (event.currentTarget.open) setApplied(false);
          else setSelections(emptySelections());
        }}
      >
        <summary ref={summary}>Calcola la primiera</summary>
        <p>
          Scegli la carta migliore per ogni seme. Se non hai preso carte di quel seme, scegli
          «Nessuna».
        </p>
        <p>
          {variant === 'scopa'
            ? 'Per concorrere servono tutti e quattro i semi.'
            : 'Quattro semi battono una primiera incompleta. Se entrambe le coppie hanno tre semi, si confrontano le due somme.'}
        </p>
        <div className="primiera-players">
          {names.map((name, player) => (
            <fieldset key={player}>
              <legend>{name}</legend>
              {PRIMIERA_SUITS.map((suit, column) => (
                <label key={suit}>
                  <span>{suit}</span>
                  <select
                    value={selections[player][column]}
                    onChange={(event) => {
                      const rank = event.currentTarget.value as PrimieraSelection;
                      setSelections((previous) =>
                        previous.map((row, i) =>
                          i === player ? row.map((card, j) => (j === column ? rank : card)) : row,
                        ),
                      );
                    }}
                  >
                    <option value="">Scegli una carta</option>
                    <option value="assente">Nessuna</option>
                    {PRIMIERA_CARDS.map(({ rank, label, value }) => (
                      <option key={rank} value={rank}>
                        {label} ({value})
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <p className="primiera-total">
                {result.rows[player].values.length > 0
                  ? `${result.rows[player].values.join(' + ')} = ${result.rows[player].total}`
                  : 'Totale: 0'}
              </p>
            </fieldset>
          ))}
        </div>
        <p role="status">
          {result.kind === 'incomplete' && 'Completa le scelte per confrontare i totali.'}
          {result.kind === 'duplicate' &&
            `Controlla ${result.suit}: la stessa carta compare due volte.`}
          {result.kind === 'no-point' && 'Semi insufficienti. Nessun punto di primiera.'}
          {result.kind === 'tie' && 'Parità. Nessun punto di primiera.'}
          {result.kind === 'winner' && `Primiera: 1 punto a ${names[result.winner]}.`}
        </p>
        <button type="button" className="chip" disabled={!canApply} onClick={confirm}>
          Inserisci nella bozza
        </button>
      </details>
      <div role="status">{applied && 'Risultato inserito nella riga Primiera.'}</div>
    </div>
  );
}
