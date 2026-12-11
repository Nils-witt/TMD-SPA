import { describe, expect, it } from 'vitest';
import { filterTextBlocks, type TextBlock } from './textBlocks';

const block = (name: string, text: string): TextBlock => ({
  id: name,
  name,
  text,
  logbook_type_id: null,
  created_at: '2026-01-01T00:00:00.000Z',
  created_by: 'a',
  updated_at: '2026-01-01T00:00:00.000Z',
  updated_by: 'a',
});

const blocks = [
  block('Shift change', 'Handover to the next shift.'),
  block('Arrival', 'Unit arrived at the scene.'),
  block('Radio check', 'Radio check with all units, all fine.'),
];

const names = (list: TextBlock[]) => list.map((b) => b.name);

describe('filterTextBlocks', () => {
  it('lists all by name without a query', () => {
    expect(names(filterTextBlocks(blocks, '  '))).toEqual([
      'Arrival',
      'Radio check',
      'Shift change',
    ]);
  });

  it('puts name matches before text matches', () => {
    expect(names(filterTextBlocks(blocks, 'SHIFT'))).toEqual(['Shift change']);
    expect(names(filterTextBlocks(blocks, 'unit'))).toEqual(['Arrival', 'Radio check']);
    expect(names(filterTextBlocks(blocks, 'radio'))).toEqual(['Radio check']);
  });

  it('needs every word', () => {
    expect(names(filterTextBlocks(blocks, 'radio fine'))).toEqual(['Radio check']);
    expect(names(filterTextBlocks(blocks, 'radio scene'))).toEqual([]);
  });
});
