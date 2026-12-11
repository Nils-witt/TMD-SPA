import { type KeyboardEvent, useState } from 'react';
import { filterTextBlocks, type TextBlock, useTextBlocks } from '@/api/textBlocks';

// The state of the /block picker, shared by the desktop and MUI dialogs: a
// filter over name and text, Up and Down move through the matches, Enter
// picks the active one.
export function useTextBlockPicker(onPick: (b: TextBlock) => void) {
  const resource = useTextBlocks();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const matches = filterTextBlocks(resource.data ?? [], query);
  const activeIndex = Math.min(active, Math.max(matches.length - 1, 0));

  const search = (q: string) => {
    setQuery(q);
    setActive(0);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const n = matches.length;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n > 0) {
      e.preventDefault();
      setActive((activeIndex + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const b = matches[activeIndex];
      if (b) onPick(b);
    }
  };

  return {
    loading: resource.data === undefined && resource.error === null,
    error: resource.error,
    empty: (resource.data ?? []).length === 0,
    query,
    search,
    matches,
    activeIndex,
    setActive,
    onKeyDown,
  };
}
