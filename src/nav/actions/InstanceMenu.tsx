import { useEffect } from 'react';
import { checkInstances, useInstanceState } from '@/api/instanceSwitch';
import { choosePinned } from '@/components/chooseInstance';
import { automaticHint, instanceHint } from '@/components/instanceText';
import { CheckIcon } from '@/components/icons';
import Menu from '@/components/menu/Menu';
import MenuItem from '@/components/menu/MenuItem';
import MenuSeparator from '@/components/menu/MenuSeparator';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import styles from './InstanceMenu.module.scss';

// Which instance the app uses: the cloud or a local cache. Hidden without a
// cache to choose.
function InstanceMenu() {
  const { instances, active } = useInstanceState();
  if (instances.length < 2) return null;
  const title = `Connected to ${active.name}`;
  return (
    <Menu
      trigger={
        <span className={styles.trigger}>
          <SymbolIcon name={active.kind === 'cache' ? 'dns' : 'cloud'} />
          <span className={styles.name}>{active.name}</span>
        </span>
      }
      label={title}
      title={title}
    >
      <Choices />
    </Menu>
  );
}

// Unticked items keep the room, so the names line up.
const tick = (on: boolean) => (on ? <CheckIcon /> : <span />);

// Mounted while the menu is open, which is when the instances are asked.
function Choices() {
  const { instances, pinned, health } = useInstanceState();
  useEffect(() => {
    void checkInstances();
  }, []);
  return (
    <>
      <MenuItem
        checked={pinned === null}
        icon={tick(pinned === null)}
        title={automaticHint}
        onClick={() => choosePinned(null)}
      >
        Automatic
      </MenuItem>
      <MenuSeparator />
      {instances.map((i) => (
        <MenuItem
          key={i.id}
          checked={pinned === i.id}
          icon={tick(pinned === i.id)}
          trailing={<span className={styles.hint}>{instanceHint(i, health.get(i.id))}</span>}
          onClick={() => choosePinned(i.id)}
        >
          {i.name}
        </MenuItem>
      ))}
    </>
  );
}

export default InstanceMenu;
