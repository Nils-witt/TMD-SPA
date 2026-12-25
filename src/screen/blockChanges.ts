// Stops everything on a screen but looking around. Its styles take the
// pointer off the controls, so a drag that starts on one still scrolls; this
// stops what gets past them. The API refuses changes from a screen anyway.

const blocked = [
  'click',
  'auxclick',
  'dblclick',
  'contextmenu',
  'submit',
  'beforeinput',
  'paste',
  'cut',
  'drop',
  'dragstart',
] as const;

const scrollKeys = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
]);

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>;

// The browser's own shortcuts (reload, full screen) stay.
export const isAllowedKey = (e: Key) =>
  scrollKeys.has(e.key) || e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key);

const stop = (e: Event) => {
  e.preventDefault();
  e.stopPropagation();
};

const stopKey = (e: KeyboardEvent) => {
  if (!isAllowedKey(e)) stop(e);
};

// In the capture phase, before any widget or the map hears of it.
export function blockChanges(root: HTMLElement): () => void {
  for (const type of blocked) root.addEventListener(type, stop, true);
  root.addEventListener('keydown', stopKey, true);
  return () => {
    for (const type of blocked) root.removeEventListener(type, stop, true);
    root.removeEventListener('keydown', stopKey, true);
  };
}
