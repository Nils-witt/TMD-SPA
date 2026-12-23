// Whether a form holds text that is not saved yet, so switching to another
// instance on its own (instanceSwitch.ts), which starts the app's views over,
// can wait for it. Forms do not report themselves: what the user typed into
// one counts until the form is gone, the field has its first value again, or
// a change the form submitted was saved.

// The part of a form field this needs.
export type EditField = {
  readonly isConnected: boolean;
  readonly type?: string;
  readonly value?: string;
  readonly checked?: boolean;
  readonly textContent?: string | null;
  readonly files?: { readonly length: number } | null;
  closest(selector: string): unknown;
};

const content = (f: EditField): string => {
  if (f.type === 'checkbox' || f.type === 'radio') return String(f.checked);
  if (f.type === 'file') return String(f.files?.length ?? 0);
  return f.value ?? f.textContent ?? '';
};

// Filters and searches hold nothing to lose.
const transient = '[role="search"]';

export function createEditTracker() {
  const first = new WeakMap<EditField, string>();
  const edited = new Set<EditField>();
  const submitted = new WeakSet<object>();

  const isOpen = (f: EditField) => f.isConnected && first.get(f) !== content(f);

  return {
    focused(f: EditField) {
      if (!edited.has(f)) first.set(f, content(f));
    },
    changed(f: EditField) {
      const form = f.closest('form');
      if (!form || f.type === 'search' || f.closest(transient)) return;
      submitted.delete(form);
      edited.add(f);
    },
    submitting(form: object) {
      submitted.add(form);
    },
    saved() {
      for (const f of edited) {
        const form = f.closest('form');
        if (!form || submitted.has(form as object)) edited.delete(f);
      }
    },
    open(): boolean {
      for (const f of edited) if (!isOpen(f)) edited.delete(f);
      return edited.size > 0;
    },
  };
}

export const openEdits = createEditTracker();

export function watchEdits(target: Document = document) {
  const field = (e: Event) => e.target as unknown as EditField;
  // In the capture phase: a form may stop its events.
  target.addEventListener('focusin', (e) => openEdits.focused(field(e)), true);
  target.addEventListener('input', (e) => openEdits.changed(field(e)), true);
  target.addEventListener('change', (e) => openEdits.changed(field(e)), true);
  target.addEventListener('submit', (e) => openEdits.submitting(e.target as object), true);
}
