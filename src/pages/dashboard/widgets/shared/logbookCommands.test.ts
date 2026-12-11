import { describe, expect, it } from 'vitest';
import type { Mission } from '@/api/missions';
import { completionAt, expandCommands, partyCommands, withoutActions } from './logbookCommands';

const ctx = {
  mission: { callee: 'Anna' } as Mission,
  principal: null,
};

describe('completionAt', () => {
  it('offers /block as an action that inserts nothing', () => {
    const c = completionAt('Note /bl', 8, ctx);
    expect(c).toEqual({
      from: 5,
      to: 8,
      suggestions: [{ value: '', label: '/block', detail: 'Insert a text block', action: 'block' }],
    });
  });

  it('offers no /block in sender and receiver', () => {
    expect(completionAt('/bl', 3, ctx, partyCommands)).toBeNull();
  });

  it('inserts what a command expands to', () => {
    expect(completionAt('/ca', 3, ctx)?.suggestions[0]?.value).toBe('Anna ');
  });
});

describe('expandCommands', () => {
  it('refuses a typed-out /block', () => {
    expect(expandCommands('See /block.', ctx)).toEqual({
      errors: ['/block: pick it from the suggestions to choose a text block.'],
    });
  });

  it('expands the others', () => {
    expect(expandCommands('Call /callee, and/or /unknown', ctx)).toEqual({
      text: 'Call Anna, and/or /unknown',
    });
  });
});

describe('withoutActions', () => {
  it('drops actions a field cannot run', () => {
    expect(withoutActions(completionAt('/b', 2, ctx), false)).toBeNull();
    expect(withoutActions(completionAt('/b', 2, ctx), true)?.suggestions).toHaveLength(1);
  });
});
