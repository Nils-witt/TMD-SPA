import { useEffect, useSyncExternalStore } from 'react';

export type ThemeSetting = 'system' | 'light' | 'dark';

export const themeSettings: readonly ThemeSetting[] = ['system', 'light', 'dark'];

// Kept in this browser only, like the map overlays: a device has its own
// light. index.html reads the same key before the first paint, so a forced
// scheme does not flash in the system's.
const key = 'universam.theme';

const listeners = new Set<() => void>();
let current: ThemeSetting = read();

function isThemeSetting(v: unknown): v is ThemeSetting {
  return themeSettings.includes(v as ThemeSetting);
}

function read(): ThemeSetting {
  try {
    const v = localStorage.getItem(key);
    return isThemeSetting(v) ? v : 'system';
  } catch {
    return 'system';
  }
}

export function setThemeSetting(setting: ThemeSetting) {
  current = setting;
  try {
    if (setting === 'system') localStorage.removeItem(key);
    else localStorage.setItem(key, setting);
  } catch {
    // Without storage the choice lasts until reload.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useThemeSetting(): ThemeSetting {
  return useSyncExternalStore(subscribe, () => current);
}

// Forces the tokens of _tokens.scss to a scheme through data-theme on <html>
// while the responsive UI is mounted. Without the attribute they follow the
// system, which is what the desktop keeps when one leaves /m.
export function useApplyThemeSetting() {
  const setting = useThemeSetting();
  useEffect(() => {
    const root = document.documentElement;
    if (setting === 'system') delete root.dataset.theme;
    else root.dataset.theme = setting;
    return () => {
      delete root.dataset.theme;
    };
  }, [setting]);
}
