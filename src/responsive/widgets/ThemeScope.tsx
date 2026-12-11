import { ThemeProvider, useColorScheme } from '@mui/material/styles';
import { useEffect, type ReactNode } from 'react';
import { useThemeSetting } from '../themeSetting';
import { theme } from './theme';

// Hands the Theme setting to MUI, which only starts from defaultMode.
function SyncMode() {
  const setting = useThemeSetting();
  const { setMode } = useColorScheme();
  useEffect(() => setMode(setting), [setMode, setting]);
  return null;
}

// Its own module, loaded lazily, so MUI stays out of the bundle the desktop
// loads. No storageManager: themeSetting.ts keeps the choice, and MUI's own
// copy in localStorage could disagree with it. noSsr sets the scheme on the
// first render instead of after a second one.
function ThemeScope({ children }: { children: ReactNode }) {
  const setting = useThemeSetting();
  return (
    <ThemeProvider theme={theme} defaultMode={setting} storageManager={null} noSsr>
      <SyncMode />
      {children}
    </ThemeProvider>
  );
}

export default ThemeScope;
