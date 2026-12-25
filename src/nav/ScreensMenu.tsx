import { useState } from 'react';
import { useOffline } from '@/api/connectivity';
import { type Screen, useScreens } from '@/api/screens';
import MenuItem from '../components/menu/MenuItem';
import MenuSeparator from '../components/menu/MenuSeparator';
import SendDialog from '../pages/dashboard/widgets/Screens/SendDialog';
import { type SendKind, sendKinds, sendLabels } from '../pages/dashboard/widgets/Screens/sendKinds';
import NavMenuItem from './NavMenuItem';
import TopLevelMenu from './TopLevelMenu';

const noScreens: readonly Screen[] = [];

// For holders of screens.control: sends what this window shows to the linked
// screens (/screen).
function ScreensMenu() {
  const { data } = useScreens();
  const offline = useOffline();
  const [kind, setKind] = useState<SendKind | null>(null);
  const linked = data?.screens.filter((s) => s.link !== null) ?? noScreens;
  const none = linked.length === 0;
  return (
    <>
      <TopLevelMenu label="Screens">
        <NavMenuItem label="Manage Screens" widget="Screens" />
        <MenuSeparator />
        {sendKinds.map((k) => (
          <MenuItem
            key={k}
            disabled={offline || none}
            title={none ? 'No screen is linked to this scope' : undefined}
            onClick={() => setKind(k)}
          >
            Send {sendLabels[k]}…
          </MenuItem>
        ))}
      </TopLevelMenu>
      {kind && (
        <SendDialog
          kind={kind}
          screens={linked}
          selected={[]}
          onDone={() => setKind(null)}
          onCancel={() => setKind(null)}
        />
      )}
    </>
  );
}

export default ScreensMenu;
