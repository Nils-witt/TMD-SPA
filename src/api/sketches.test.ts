import { describe, expect, it } from 'vitest';
import { toWireOp } from './sketches';

describe('toWireOp', () => {
  it('moves a put op id into its shape or group', () => {
    const group = { parent_id: null, name: 'g' };
    expect(toWireOp({ op: 'put_group', id: 'x', group })).toEqual({
      op: 'put_group',
      group: { parent_id: null, name: 'g', id: 'x' },
    });
  });

  it('keeps a delete op as it is', () => {
    expect(toWireOp({ op: 'delete_shape', id: 'x' })).toEqual({ op: 'delete_shape', id: 'x' });
  });
});
