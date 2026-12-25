import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import type { MapStyle, Overlay } from '@/api/maps';
import type { WmtsLayer } from '@/api/wmtsLayers';
import { storageSupported } from '@/api/storageEstimate';
import StorageUsage from '@/components/StorageUsage';
import { FieldRow, FormActions, Section, WidgetForm } from '@/components/form';
import WidgetActionBar, { WidgetAction } from '../shared/WidgetActionBar';
import styles from './Map.module.scss';
import OverlayDownloadButton from './OverlayDownloadButton';
import { defaultOverlayState, type OverlayState } from './overlayState';
import { maxZoom, minZoom, parseZoom } from './selectionZoom';

type Props = {
  selectionZoom: number;
  onSelectionZoomChange: (zoom: number) => void;
  mapStyles: readonly MapStyle[];
  // What the map shows while styleId is empty.
  layoutStyle: MapStyle | undefined;
  styleId: string;
  onStyleChange: (id: string) => void;
  // Empty when the API has no tile server, or the caller offers them elsewhere.
  overlays: readonly Overlay[];
  // Empty when the caller offers them elsewhere.
  wmtsLayers: readonly WmtsLayer[];
  overlayState: Readonly<Record<string, OverlayState>>;
  onOverlayChange: (id: string, state: OverlayState) => void;
};

// The widget has one action bar: further actions join Options in it.
type BarProps = Props & { actions?: ReactNode };

// Opened from the widget's action bar as a modal dialog. Every change applies
// at once, so the map behind the backdrop shows it; Done, Escape and the
// backdrop close it.
function MapOptions({ actions, ...props }: BarProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <WidgetActionBar label="Map">
        <WidgetAction pressed={open} title="Map options" onClick={() => setOpen(true)}>
          Options
        </WidgetAction>
        {actions}
      </WidgetActionBar>
      {open && <MapOptionsDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

// Opens when mounted; the parent unmounts it to close it.
function MapOptionsDialog({
  selectionZoom,
  onSelectionZoomChange,
  mapStyles,
  layoutStyle,
  styleId,
  onStyleChange,
  overlays,
  wmtsLayers,
  overlayState,
  onOverlayChange,
  onClose,
}: Props & { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Several maps may be on one dashboard.
  const id = useId();
  // Kept as typed, so the field can be cleared while editing; only a valid
  // number reaches the map.
  const [zoomText, setZoomText] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.optionsDialog}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        // Escape: closing is up to the parent, which unmounts the dialog.
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <WidgetForm
        onSubmit={(e) => {
          e.preventDefault();
          onClose();
        }}
      >
        <h2 id={`${id}-title`}>Map Options</h2>
        {mapStyles.length > 1 && (
          <Section legend="Background">
            <FieldRow id={`${id}-style`} label="Background map">
              <select
                id={`${id}-style`}
                className="grow"
                value={styleId}
                onChange={(e) => onStyleChange(e.target.value)}
              >
                <option value="">Default{layoutStyle ? ` (${layoutStyle.name})` : ''}</option>
                {mapStyles
                  .toSorted((a, b) => a.name.localeCompare(b.name))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </FieldRow>
          </Section>
        )}
        <Section legend="Selection">
          <FieldRow id={`${id}-zoom`} label="Zoom on selection">
            <input
              id={`${id}-zoom`}
              type="number"
              min={minZoom}
              max={maxZoom}
              step={1}
              value={zoomText ?? String(selectionZoom)}
              title="The map zooms in at least this far to the selected mission."
              onChange={(e) => {
                setZoomText(e.target.value);
                const z = parseZoom(e.target.valueAsNumber);
                if (z !== undefined) onSelectionZoomChange(z);
              }}
              onBlur={() => setZoomText(null)}
            />
          </FieldRow>
        </Section>
        {overlays.length > 0 && (
          <Section legend="Overlays">
            <ul className={styles.overlayList}>
              {overlays.map((o) => (
                <OverlayItem
                  key={o.id}
                  overlay={o}
                  state={overlayState[o.id] ?? defaultOverlayState}
                  onChange={(st) => onOverlayChange(o.id, st)}
                  action={<OverlayDownloadButton overlay={o} name={o.name || o.id} />}
                />
              ))}
            </ul>
          </Section>
        )}
        {wmtsLayers.length > 0 && (
          <Section legend="WMTS layers">
            <ul className={styles.overlayList}>
              {wmtsLayers.map((l) => (
                <OverlayItem
                  key={l.id}
                  overlay={l}
                  state={overlayState[l.id] ?? defaultOverlayState}
                  onChange={(st) => onOverlayChange(l.id, st)}
                />
              ))}
            </ul>
          </Section>
        )}
        {storageSupported() && (
          <Section legend="Storage">
            <StorageUsage />
          </Section>
        )}
        <FormActions submitLabel="Done" />
      </WidgetForm>
    </dialog>
  );
}

function OverlayItem({
  overlay,
  state,
  onChange,
  action,
}: {
  overlay: { id: string; name: string; description: string };
  state: OverlayState;
  onChange: (state: OverlayState) => void;
  action?: ReactNode;
}) {
  const name = overlay.name || overlay.id;
  return (
    <li className={styles.overlayItem}>
      <div className={styles.overlayHead}>
        <label className={styles.overlayName} title={overlay.description || undefined}>
          <input
            type="checkbox"
            checked={state.on}
            onChange={(e) => onChange({ ...state, on: e.target.checked })}
          />
          <span>{name}</span>
        </label>
        {action}
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={state.opacity}
        disabled={!state.on}
        aria-label={`Opacity of ${name}`}
        onChange={(e) => onChange({ ...state, opacity: Number(e.target.value) })}
      />
    </li>
  );
}

export default MapOptions;
