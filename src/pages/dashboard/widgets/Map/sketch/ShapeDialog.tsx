import { useId, useState } from 'react';
import { maxSketchNameLength, type SignSpec } from '@/api/sketches';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FieldRow, SectionText } from '@/components/form';
import { SignFields } from './SignEditor';
import { pruneSign, showsName, withSignName } from './signs';
import styles from './Sketch.module.scss';

// Names a new shape, renames one, or edits a sign: cancel (or Escape) on a
// new shape removes it. A sign's name follows the shape's while its base
// shape shows one.
export default function ShapeDialog({
  title,
  confirmLabel,
  shapeId,
  initialName,
  initialSign,
  onConfirm,
  onCancel,
}: {
  title: string;
  confirmLabel: string;
  // Shown with a copy button, for a stored shape.
  shapeId?: string;
  initialName: string;
  // Only for a sign.
  initialSign?: SignSpec;
  onConfirm: (name: string, sign: SignSpec | null) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(initialName);
  const [sign, setSign] = useState(initialSign);
  const [copied, setCopied] = useState(false);

  const changeSign = (next: SignSpec) => {
    // A name typed into the sign renames the shape.
    if (showsName(next) && next.name !== sign?.name && next.name) setName(next.name);
    setSign(next);
  };

  return (
    <ConfirmDialog
      title={title}
      confirmLabel={confirmLabel}
      onCancel={onCancel}
      onConfirm={async () => {
        const trimmed = name.trim();
        if (!trimmed) throw new Error('A name is required.');
        onConfirm(trimmed, sign ? pruneSign(withSignName(sign, trimmed)) : null);
      }}
      message={
        <>
          <FieldRow id={`${id}-name`} label="Name" marked>
            <input
              id={`${id}-name`}
              className="grow"
              name="name"
              autoComplete="off"
              // Before the dialog's buttons, so it gets the focus.
              autoFocus
              required
              maxLength={maxSketchNameLength}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (sign) setSign(withSignName(sign, e.target.value));
              }}
            />
          </FieldRow>
          {shapeId && (
            <SectionText>
              <span className={styles.row}>
                <span className={`${styles.mono} ${styles.grow}`}>{shapeId}</span>
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={() =>
                    void navigator.clipboard?.writeText(shapeId).then(() => setCopied(true))
                  }
                >
                  {copied ? 'Copied' : 'Copy ID'}
                </button>
              </span>
            </SectionText>
          )}
          {sign && <SignFields value={sign} onChange={changeSign} />}
        </>
      }
    />
  );
}
