import { useEffect, useId, useRef } from 'react';
import type { TextBlock } from '@/api/textBlocks';
import { FormError } from '@/components/form';
import Spinner from '@/components/Spinner';
import { useCatalogs } from '@/data/catalogContext';
import { useTextBlockPicker } from '../shared/textBlockPicker';
import styles from './TextBlockPicker.module.scss';

type Props = {
  onPick: (b: TextBlock) => void;
  onCancel: () => void;
};

// Opens when mounted, with the filter focused; Escape and the backdrop close
// it. A click or Enter picks a block.
function TextBlockPicker({ onPick, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const listId = `${id}-list`;
  const picker = useTextBlockPicker(onPick);
  const typeName = new Map(useCatalogs().logbookTypes.items.map((t) => [t.id, t.name]));

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // Keeps the active block in view while moving with the keys.
  useEffect(() => {
    document.getElementById(`${id}-${picker.activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [id, picker.activeIndex]);

  const optionId = (i: number) => `${id}-${i}`;

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      // It sits in the entry's form, whose Cmd+Enter would add the entry.
      onKeyDown={(e) => e.stopPropagation()}
    >
      <h2 id={`${id}-title`}>Insert text block</h2>
      <input
        className={styles.filter}
        type="search"
        placeholder="Filter by name or text…"
        aria-label="Filter text blocks"
        value={picker.query}
        onChange={(e) => picker.search(e.target.value)}
        onKeyDown={picker.onKeyDown}
        role="combobox"
        aria-expanded
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={picker.matches.length > 0 ? optionId(picker.activeIndex) : undefined}
        autoComplete="off"
        autoFocus
      />
      {picker.loading ? (
        <Spinner compact />
      ) : (
        <div id={listId} role="listbox" aria-label="Text blocks" className={styles.list}>
          {picker.matches.length === 0 && (
            <p className="muted">
              {picker.empty
                ? 'No text blocks yet. They are managed under Admin → Text Blocks.'
                : 'No text block matches.'}
            </p>
          )}
          {picker.matches.map((b, i) => {
            const type = b.logbook_type_id ? typeName.get(b.logbook_type_id) : undefined;
            return (
              <div
                key={b.id}
                id={optionId(i)}
                role="option"
                aria-selected={i === picker.activeIndex}
                className={`${styles.option} ${i === picker.activeIndex ? styles.active : ''}`}
                // Keep focus in the filter.
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => onPick(b)}
                onPointerEnter={() => picker.setActive(i)}
              >
                <span className={styles.name}>
                  {b.name}
                  {type && <span className={styles.type}>{type}</span>}
                </span>
                <span className={styles.text}>{b.text}</span>
              </div>
            );
          })}
        </div>
      )}
      <FormError error={picker.error} onClose={onCancel} />
      <div className={styles.actions}>
        <span className="muted">↑↓ to choose, Enter to insert</span>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}

export default TextBlockPicker;
