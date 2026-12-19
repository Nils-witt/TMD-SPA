import { useId } from 'react';
import { type SignPart, type SignSpec, signPartLimits } from '@/api/sketches';
import { FieldRow } from '@/components/form';
import { acceptedParts, type Choice, partChoices, signUrl } from './signs';
import styles from './Sketch.module.scss';

const partLabels: Record<SignPart, string> = {
  grundzeichen: 'Base shape',
  organisation: 'Organisation',
  organisationName: 'Organisation name',
  fachaufgabe: 'Task',
  einheit: 'Unit size',
  verwaltungsstufe: 'Administrative level',
  funktion: 'Function',
  symbol: 'Symbol',
  text: 'Symbol text',
  name: 'Name',
  typ: 'Type',
  farbe: 'Colour',
};

// Deprecated choices are offered only to keep a sign that uses one.
const offered = (list: readonly Choice[], value: string | undefined) =>
  list.filter((c) => !c.deprecated || c.id === value);

// The parts of a DV 102 sign with a live preview; only the parts the base
// shape shows are offered.
export function SignFields({
  value,
  onChange,
}: {
  value: SignSpec;
  onChange: (spec: SignSpec) => void;
}) {
  const id = useId();
  const parts: SignPart[] = ['grundzeichen', ...acceptedParts(value.grundzeichen)];
  const url = signUrl(value);
  const set = (part: SignPart, v: string) => onChange({ ...value, [part]: v || undefined });
  return (
    <>
      <div className={styles.preview} aria-live="polite">
        {url ? (
          <img src={url} alt="Preview of the sign" />
        ) : (
          <span className={styles.muted}>This sign cannot be drawn.</span>
        )}
      </div>
      {parts.map((part) => {
        const choices = partChoices[part];
        const fid = `${id}-${part}`;
        return (
          <FieldRow key={part} id={fid} label={partLabels[part]}>
            {choices ? (
              <select
                id={fid}
                className="grow"
                value={value[part] ?? ''}
                onChange={(e) => set(part, e.target.value)}
              >
                {part !== 'grundzeichen' && <option value="">None</option>}
                {offered(choices, value[part]).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={fid}
                className="grow"
                name={part}
                autoComplete="off"
                maxLength={signPartLimits[part]}
                value={value[part] ?? ''}
                onChange={(e) => set(part, e.target.value)}
              />
            )}
          </FieldRow>
        );
      })}
    </>
  );
}
