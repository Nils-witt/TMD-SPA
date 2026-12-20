import { type ReactNode, useId } from 'react';
import styles from './MenuGroup.module.scss';

// A titled section of a dropdown. The title is not an item, so the arrow
// keys skip it; screen readers announce it as the group's name.
function MenuGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={styles.group}>
      <div id={id} className={styles.heading}>
        {label}
      </div>
      {children}
    </div>
  );
}

export default MenuGroup;
