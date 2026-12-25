import { useEffect, useId } from 'react';
import { checkInstances, useInstanceState } from '@/api/instanceSwitch';
import { onScreen } from '@/api/screenMode';
import { choosePinned } from './chooseInstance';
import { automaticHint, instanceHint } from './instanceText';
import styles from './InstancePicker.module.scss';

type Props = {
  // The group's label: its own legend, or the ID of a heading.
  legend?: string;
  labelledBy?: string;
  className?: string;
};

// Chooses the instance the app uses: automatically (not on a screen), or
// always the same one.
// Only listed instances can be chosen, so the user's token goes nowhere else.
// Nothing without a second instance.
function InstancePicker({ legend, labelledBy, className = '' }: Props) {
  const { instances, active, pinned, health } = useInstanceState();
  const name = useId();
  const shown = instances.length > 1;
  // A screen stays at the instance it was put at.
  const chosen = onScreen() ? active.id : pinned;

  useEffect(() => {
    if (shown) void checkInstances();
  }, [shown]);

  if (!shown) return null;
  const option = (id: string | null, label: string, hint: string) => (
    <label key={id ?? 'automatic'} className={styles.option}>
      <input type="radio" name={name} checked={chosen === id} onChange={() => choosePinned(id)} />
      <span className={styles.text}>
        <span>{label}</span>
        {hint && <span className={styles.hint}>{hint}</span>}
      </span>
    </label>
  );
  return (
    <fieldset className={`${styles.picker} ${className}`} aria-labelledby={labelledBy}>
      {legend && <legend className={styles.legend}>{legend}</legend>}
      {!onScreen() && option(null, 'Automatic', automaticHint)}
      {instances.map((i) =>
        option(
          i.id,
          i.id === active.id ? `${i.name} (in use)` : i.name,
          instanceHint(i, health.get(i.id)),
        ),
      )}
    </fieldset>
  );
}

export default InstancePicker;
