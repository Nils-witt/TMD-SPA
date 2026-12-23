import { describe, expect, it } from 'vitest';
import { createEditTracker, type EditField } from './openEdits';

type Field = { -readonly [K in keyof EditField]: EditField[K] };

const field = (form: object | null, over: Partial<Field> = {}): Field => ({
  isConnected: true,
  value: '',
  closest: (s) => (s === 'form' ? form : null),
  ...over,
});

const type = (t: ReturnType<typeof createEditTracker>, f: Field, value: string) => {
  t.focused(f);
  f.value = value;
  t.changed(f);
};

describe('edit tracker', () => {
  it('is open from the first change until the text is gone', () => {
    const t = createEditTracker();
    const f = field({}, { value: 'old' });
    t.focused(f);
    expect(t.open()).toBe(false);
    type(t, f, 'new');
    expect(t.open()).toBe(true);
    // Focused again, the first value still counts.
    t.focused(f);
    f.value = 'old';
    expect(t.open()).toBe(false);
  });

  it('closes with the form', () => {
    const t = createEditTracker();
    const f = field({});
    type(t, f, 'x');
    f.isConnected = false;
    expect(t.open()).toBe(false);
  });

  it('closes when the submitted change was saved, not when it failed', () => {
    const t = createEditTracker();
    const [one, other] = [{}, {}];
    const [a, b] = [field(one), field(other)];
    type(t, a, 'x');
    type(t, b, 'y');
    t.submitting(one);
    expect(t.open()).toBe(true);
    t.saved();
    b.value = '';
    expect(t.open()).toBe(false);
  });

  it('ignores searches, filters and fields outside a form', () => {
    const t = createEditTracker();
    type(t, field(null), 'x');
    type(t, field({}, { type: 'search' }), 'x');
    type(t, field({}, { closest: () => ({}) }), 'x');
    expect(t.open()).toBe(false);
  });

  it('counts a checkbox by its state', () => {
    const t = createEditTracker();
    const f = field({}, { type: 'checkbox', value: 'on', checked: false });
    t.focused(f);
    f.checked = true;
    t.changed(f);
    expect(t.open()).toBe(true);
  });
});
