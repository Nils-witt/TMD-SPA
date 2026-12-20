import { useMemo } from 'react';
import { type SketchTimelinePoint, useSketchTimeline } from '@/api/sketches';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import styles from './Sketch.module.scss';

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });

const pointLabel = (p: SketchTimelinePoint) =>
  `${timeFormat.format(new Date(p.created_at))}${p.description ? ` · ${p.description}` : ''}`;

// Steps through the sketch's past states, oldest to newest; null is the
// latest, the live sketch. A past state is shown read-only. onChange gets
// the point, whose time the map shows the units at.
export default function TimelineBar({
  pointId,
  onChange,
  loadError,
}: {
  pointId: string | null;
  onChange: (point: SketchTimelinePoint | null) => void;
  loadError: string | null;
}) {
  const timeline = useSketchTimeline(true);
  const points = useMemo(
    () => (timeline.data ?? []).toSorted((a, b) => a.created_at.localeCompare(b.created_at)),
    [timeline.data],
  );
  const index = pointId ? points.findIndex((p) => p.id === pointId) : -1;
  // The slider's last stop is Latest.
  const at = index < 0 ? points.length : index;
  const go = (i: number) => onChange(i >= points.length ? null : (points[i] ?? null));

  return (
    <div className={styles.timeline} role="group" aria-label="Timeline">
      <button
        type="button"
        className={styles.iconButton}
        aria-label="Earlier state"
        title="Earlier"
        disabled={at === 0}
        onClick={() => go(at - 1)}
      >
        <SymbolIcon name="chevron_left" />
      </button>
      <input
        type="range"
        aria-label="State of the sketch"
        min={0}
        max={points.length}
        value={at}
        onChange={(e) => go(Number(e.target.value))}
      />
      <button
        type="button"
        className={styles.iconButton}
        aria-label="Later state"
        title="Later"
        disabled={at >= points.length}
        onClick={() => go(at + 1)}
      >
        <SymbolIcon name="chevron_right" />
      </button>
      <select
        aria-label="Point in time"
        value={pointId ?? ''}
        onChange={(e) => onChange(points.find((p) => p.id === e.target.value) ?? null)}
      >
        <option value="">Latest</option>
        {points.toReversed().map((p) => (
          <option key={p.id} value={p.id}>
            {pointLabel(p)}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={styles.iconButton}
        disabled={pointId === null}
        onClick={() => onChange(null)}
      >
        Latest
      </button>
      {(timeline.error || loadError) && (
        <span className={styles.muted} role="status">
          {timeline.error ?? loadError}
        </span>
      )}
    </div>
  );
}
