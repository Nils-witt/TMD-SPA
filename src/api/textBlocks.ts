import { request } from './client';
import type { EntityMeta } from './entity';
import { listFetcher } from './list';
import { useResource } from './resource';

// The admin defined texts a logbook entry can start from (/block in the entry
// field). A block may name a logbook type, which picking it selects. Names are
// unique (case-insensitive); written with catalogs.manage. Not personal data,
// so it is kept for offline use like any resource.
export type TextBlock = EntityMeta & {
  id: string;
  name: string;
  text: string;
  // null without a type; a deleted type stays on the block.
  logbook_type_id: string | null;
};

export type TextBlockInput = { name: string; text: string; logbook_type_id: string | null };

export const maxTextBlockNameLength = 200;
export const maxTextBlockTextLength = 10000;

export const textBlocksPath = '/api/v1/text-blocks';
const blockPath = (id: string) => `${textBlocksPath}/${encodeURIComponent(id)}`;

const fetchTextBlocks = listFetcher<TextBlock>('text_blocks');

export const useTextBlocks = () => useResource<TextBlock[]>(textBlocksPath, fetchTextBlocks);

// Deleting is soft; entries written from a block keep their text.
export const textBlocksApi = {
  create: (input: TextBlockInput) =>
    request<TextBlock>(textBlocksPath, { method: 'POST', body: JSON.stringify(input) }),
  patch: (id: string, input: Partial<TextBlockInput>) =>
    request<TextBlock>(blockPath(id), { method: 'PATCH', body: JSON.stringify(input) }),
  remove: (id: string) => request<void>(blockPath(id), { method: 'DELETE' }),
};

// The blocks whose name or text contains every word of query, ignoring case,
// those matching by name first, each group by name.
export function filterTextBlocks(blocks: readonly TextBlock[], query: string): TextBlock[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const byName = (a: TextBlock, b: TextBlock) => a.name.localeCompare(b.name);
  if (words.length === 0) return blocks.toSorted(byName);
  const inName: TextBlock[] = [];
  const inText: TextBlock[] = [];
  for (const b of blocks) {
    const name = b.name.toLowerCase();
    const all = `${name}\n${b.text.toLowerCase()}`;
    if (!words.every((w) => all.includes(w))) continue;
    (words.every((w) => name.includes(w)) ? inName : inText).push(b);
  }
  return [...inName.toSorted(byName), ...inText.toSorted(byName)];
}
