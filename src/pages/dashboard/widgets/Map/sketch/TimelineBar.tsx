import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { type SketchTimelinePoint, useSketchTimeline } from '@/api/sketches';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import styles from './Sketch.module.scss';
import {
  MIN_SPAN,
  MAX_SPAN,
  clamp,
  lastAtOrBefore,
  nearby,
  nextLevel,
  pxPerMinute,
  snapToStep,
  spanText,
  stepFor,
  stepText,
  ticks,
  toMinutes,
  toMs,
} from './timeRuler';

const headFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
});
const clockFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const pointFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });

// A settled playhead this close (in pixels) to a state or to now lands on it.
const SNAP_PX = 10;
// Within this many minutes of now counts as now, so the bar goes live.
const LIVE_EPSILON = 0.5;
const minuteNow = () => toMinutes(Date.now());
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const easeOut = (k: number) => 1 - (1 - k) ** 3;

type Drag = {
  id: number;
  x0: number;
  p0: number;
  moved: boolean;
  lastX: number;
  lastT: number;
  v: number;
};

/**
 * A time ruler over the sketch's past: the time under the fixed playhead in
 * the middle picks the state in effect then (the newest saved state by then)
 * and the time the map shows the units at. Saved states are marked on the
 * tape, and the playhead snaps to them. It reaches from the first saved state
 * to now; at now (null) the bar is live and shows the current sketch.
 * onChange is called once the tape settles, not while it moves, as each
 * call loads a snapshot and the units' past positions.
 */
export default function TimelineBar({
  at,
  onChange,
  loadError,
}: {
  at: string | null;
  onChange: (point: SketchTimelinePoint | null, at: string | null) => void;
  loadError: string | null;
}) {
  const timeline = useSketchTimeline(true);
  const points = useMemo(
    () => (timeline.data ?? []).toSorted((a, b) => a.updated_at.localeCompare(b.updated_at)),
    [timeline.data],
  );
  const times = useMemo(() => points.map((p) => toMinutes(Date.parse(p.updated_at))), [points]);

  const [now, setNow] = useState(minuteNow);
  useEffect(() => {
    const id = setInterval(() => setNow(minuteNow()), 30_000);
    return () => clearInterval(id);
  }, []);

  const tape = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const el = tape.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width || 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lo = times[0] ?? now;
  const hi = Math.max(now, lo);
  const maxSpan = clamp(((hi - lo) / 60) * 1.1, 24, MAX_SPAN);
  const [span, setSpan] = useState(6);
  const shownSpan = clamp(span, MIN_SPAN, maxSpan);

  // The position while the tape is dragged or animates; otherwise it follows
  // the chosen time, or now while live.
  const [draft, setDraft] = useState<number | null>(null);
  const pos = draft ?? (at ? toMinutes(Date.parse(at)) : hi);
  const ppm = pxPerMinute(width, shownSpan);
  const step = stepFor(ppm);
  const live = draft === null && at === null;
  const disabled = times.length === 0;

  // Handlers and listeners outlive the render they were made in.
  const latest = useRef({ pos, ppm, step, lo, hi, times, points, shownSpan, maxSpan, onChange });
  useEffect(() => {
    latest.current = { pos, ppm, step, lo, hi, times, points, shownSpan, maxSpan, onChange };
  });
  const anim = useRef(0);
  const zoomAnim = useRef(0);
  const wheelTimer = useRef(0);
  const drag = useRef<Drag | null>(null);
  const pointers = useRef(new Map<number, number>());
  const pinch = useRef<{ d0: number; s0: number } | null>(null);
  useEffect(
    () => () => {
      cancelAnimationFrame(anim.current);
      cancelAnimationFrame(zoomAnim.current);
      clearTimeout(wheelTimer.current);
    },
    [],
  );

  const move = (p: number) => {
    const { lo: l, hi: h } = latest.current;
    latest.current.pos = clamp(p, l, h);
    setDraft(latest.current.pos);
  };

  const commit = (t: number) => {
    const { hi: h, times: ts, points: ps, onChange: change } = latest.current;
    setDraft(null);
    if (t >= h - LIVE_EPSILON) {
      change(null, null);
      return;
    }
    const i = Math.max(0, lastAtOrBefore(ts, t));
    const p = ps[i] ?? null;
    // On a state, its own time, so the units match the state exactly.
    change(p, p && ts[i] === t ? p.updated_at : new Date(Math.round(toMs(t))).toISOString());
  };

  // The settled position: a state or now when close, else the step's grid.
  const settle = (t: number) => {
    const { ppm: scale, step: s, lo: l, hi: h, times: ts } = latest.current;
    const mark = nearby([...ts, h], t, scale, SNAP_PX);
    return clamp(mark ?? snapToStep(t, s), l, h);
  };

  const animateTo = (target: number, exact = false) => {
    cancelAnimationFrame(anim.current);
    const { lo: l, hi: h, ppm: scale } = latest.current;
    const to = exact ? clamp(target, l, h) : settle(target);
    const from = latest.current.pos;
    const dist = to - from;
    if (reduceMotion() || Math.abs(dist * scale) < 0.5) {
      commit(to);
      return;
    }
    const dur = Math.min(450, 180 + Math.abs(dist) * scale * 0.4);
    const t0 = performance.now();
    const frame = (nowMs: number) => {
      const k = Math.min(1, (nowMs - t0) / dur);
      if (k < 1) {
        move(from + dist * easeOut(k));
        anim.current = requestAnimationFrame(frame);
      } else commit(to);
    };
    anim.current = requestAnimationFrame(frame);
  };

  const zoomTo = (h: number) => {
    cancelAnimationFrame(zoomAnim.current);
    const { shownSpan: from, maxSpan: max } = latest.current;
    const to = clamp(h, MIN_SPAN, max);
    if (reduceMotion() || Math.abs(to - from) < 0.001) {
      setSpan(to);
      return;
    }
    const t0 = performance.now();
    const a = Math.log(from);
    const b = Math.log(to);
    const frame = (nowMs: number) => {
      const k = Math.min(1, (nowMs - t0) / 240);
      setSpan(Math.exp(a + (b - a) * easeOut(k)));
      if (k < 1) zoomAnim.current = requestAnimationFrame(frame);
    };
    zoomAnim.current = requestAnimationFrame(frame);
  };
  const zoom = (inwards: boolean) =>
    zoomTo(nextLevel(latest.current.shownSpan, inwards, latest.current.maxSpan));

  // Wheel (and Safari's pinch) need non-passive listeners to keep the page
  // and the map from scrolling or zooming too.
  useEffect(() => {
    const el = tape.current;
    if (!el) return;
    let gestureSpan = 0;
    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 16 : 1;
      // Ctrl/⌘ + wheel and a trackpad pinch (reported as ctrl + wheel) zoom.
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        cancelAnimationFrame(zoomAnim.current);
        const { shownSpan: s, maxSpan: max } = latest.current;
        setSpan(clamp(s * Math.exp(e.deltaY * unit * 0.01), MIN_SPAN, max));
        return;
      }
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      e.preventDefault();
      cancelAnimationFrame(anim.current);
      move(latest.current.pos + (delta * unit) / latest.current.ppm);
      clearTimeout(wheelTimer.current);
      wheelTimer.current = window.setTimeout(() => animateTo(latest.current.pos), 160);
    };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureSpan = latest.current.shownSpan;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const scale = (e as Event & { scale?: number }).scale ?? 1;
      setSpan(clamp(gestureSpan / scale, MIN_SPAN, latest.current.maxSpan));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart);
    el.addEventListener('gesturechange', onGestureChange);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
    };
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pointers.current.set(e.pointerId, e.clientX);
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(anim.current);
    if (pointers.current.size === 2) {
      const [a = 0, b = 0] = [...pointers.current.values()];
      pinch.current = { d0: Math.max(20, Math.abs(a - b)), s0: latest.current.shownSpan };
      drag.current = null;
      return;
    }
    if (pointers.current.size > 2) return;
    e.currentTarget.focus({ preventScroll: true });
    drag.current = {
      id: e.pointerId,
      x0: e.clientX,
      p0: latest.current.pos,
      moved: false,
      lastX: e.clientX,
      lastT: performance.now(),
      v: 0,
    };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, e.clientX);
    if (pinch.current && pointers.current.size >= 2) {
      const [a = 0, b = 0] = [...pointers.current.values()];
      const { d0, s0 } = pinch.current;
      setSpan(clamp((s0 * d0) / Math.max(20, Math.abs(a - b)), MIN_SPAN, latest.current.maxSpan));
      return;
    }
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < 4) return;
    d.moved = true;
    const t = performance.now();
    d.v = 0.8 * ((e.clientX - d.lastX) / Math.max(1, t - d.lastT)) + 0.2 * d.v;
    d.lastX = e.clientX;
    d.lastT = t;
    move(d.p0 - dx / latest.current.ppm);
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    if (pinch.current) {
      if (pointers.current.size < 2) pinch.current = null;
      return;
    }
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    const { pos: p, ppm: scale } = latest.current;
    if (e.type === 'pointercancel') animateTo(p);
    else if (!d.moved) {
      // A tap moves the tapped time under the playhead.
      const r = e.currentTarget.getBoundingClientRect();
      animateTo(p + (e.clientX - r.left - r.width / 2) / scale);
    } else {
      const fling = performance.now() - d.lastT < 80 ? d.v * 220 : 0;
      animateTo(p - fling / scale);
    }
  };

  // The neighbouring states of the position; past the last one is now.
  const prevState = () => {
    const i = lastAtOrBefore(times, pos - 1e-6);
    return times[i] ?? null;
  };
  const nextState = () => times[lastAtOrBefore(times, pos + 1e-6) + 1] ?? hi;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === '+' || e.key === '=') zoom(true);
    else if (e.key === '-' || e.key === '_') zoom(false);
    else if (e.key === 'Home') animateTo(lo, true);
    else if (e.key === 'End') animateTo(hi, true);
    else {
      const delta = {
        ArrowLeft: -step,
        ArrowDown: -step,
        ArrowRight: step,
        ArrowUp: step,
        PageDown: -60,
        PageUp: 60,
      }[e.key];
      if (delta === undefined) return;
      animateTo(snapToStep(pos, step) + delta, true);
    }
    e.preventDefault();
  };

  const visible = ticks(pos, width, shownSpan);
  const xOf = (t: number) => width / 2 + (t - pos) * ppm;
  const stateIndex = lastAtOrBefore(times, pos);
  const state = stateIndex >= 0 ? points[stateIndex] : null;
  const prev = prevState();
  const headText = headFormat.format(toMs(pos));
  const stateText = live
    ? 'Current sketch'
    : state
      ? `State of ${pointFormat.format(new Date(state.updated_at))}${state.description ? ` · ${state.description}` : ''}`
      : 'No saved state';
  const error = timeline.error ?? loadError;

  return (
    <div className={styles.timeline} role="group" aria-label="Timeline">
      <div className={styles.timelineHead}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Earlier state"
          title="Earlier state"
          disabled={disabled || prev === null}
          onClick={() => prev !== null && animateTo(prev, true)}
        >
          <SymbolIcon name="chevron_left" />
        </button>
        <div className={styles.timelineText}>
          <span className={styles.timelineTime}>{headText}</span>
          <span className={styles.timelineState} title={stateText}>
            {error ?? stateText}
          </span>
        </div>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Later state"
          title="Later state"
          disabled={disabled || live}
          onClick={() => animateTo(nextState(), true)}
        >
          <SymbolIcon name="chevron_right" />
        </button>
        <span className={styles.timelineZoomInfo} aria-live="polite">
          {spanText(shownSpan)} · {stepText(step)}
        </span>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Zoom out: show more time"
          title="Zoom out"
          disabled={disabled || shownSpan >= maxSpan - 0.001}
          onClick={() => zoom(false)}
        >
          <SymbolIcon name="zoom_out" />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Zoom in: finer steps"
          title="Zoom in"
          disabled={disabled || shownSpan <= MIN_SPAN + 0.001}
          onClick={() => zoom(true)}
        >
          <SymbolIcon name="zoom_in" />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-pressed={live}
          title="Show the current sketch"
          disabled={disabled}
          onClick={() => animateTo(hi, true)}
        >
          Live
        </button>
      </div>
      <div className={styles.timelineTrack}>
        <div
          ref={tape}
          className={styles.timelineTape}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="Point in time"
          aria-disabled={disabled}
          aria-valuemin={Math.floor(lo)}
          aria-valuemax={Math.ceil(hi)}
          aria-valuenow={Math.round(pos)}
          aria-valuetext={live ? `${headText}, live` : headText}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        >
          {xOf(lo) > 0 && (
            <div className={styles.timelineOutside} style={{ left: 0, width: xOf(lo) }} />
          )}
          {xOf(hi) < width && (
            <div className={styles.timelineOutside} style={{ left: xOf(hi), right: 0 }} />
          )}
          {visible.map((t) => (
            <span
              key={t.t}
              className={styles.tick}
              data-level={t.level}
              style={{ left: t.x.toFixed(1) + 'px' }}
            >
              <i />
              {t.label && <b>{(t.level === 'day' ? dayFormat : clockFormat).format(toMs(t.t))}</b>}
            </span>
          ))}
          {times.map((t, i) => {
            const x = xOf(t);
            return x < -8 || x > width + 8 ? null : (
              <span
                key={points[i]?.id ?? t}
                className={styles.stateMark}
                data-current={i === stateIndex && !live ? '' : undefined}
                style={{ left: x.toFixed(1) + 'px' }}
              />
            );
          })}
        </div>
        <div className={styles.playhead} aria-hidden="true" />
      </div>
    </div>
  );
}
