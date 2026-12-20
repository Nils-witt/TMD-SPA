import type { ReactNode } from 'react';
import styles from './MenuColumns.module.scss';

// Flows a long dropdown's MenuGroups into two columns, top to bottom and then
// left to right, the order the arrow keys follow too, so it stays short
// enough for the screen.
const MenuColumns = ({ children }: { children: ReactNode }) => (
  <div className={styles.columns}>{children}</div>
);

export default MenuColumns;
