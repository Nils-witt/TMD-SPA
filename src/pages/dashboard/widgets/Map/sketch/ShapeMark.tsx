import type { ShapeRow } from './model';
import { signUrl } from './signs';
import styles from './Sketch.module.scss';

// A sign shows itself, as its colour says nothing; other shapes their colour.
// The name follows, so the image needs no text of its own.
export default function ShapeMark({ shape }: { shape: ShapeRow }) {
  const url = shape.kind === 'sign' && shape.sign ? signUrl(shape.sign) : null;
  return url ? (
    <img className={styles.signMark} src={url} alt="" />
  ) : (
    <span className={styles.dot} style={{ '--swatch': shape.color } as React.CSSProperties} />
  );
}
