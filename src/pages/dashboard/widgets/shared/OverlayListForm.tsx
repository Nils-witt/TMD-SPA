import { type FormEvent, useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import { useOverlays } from '@/api/maps';
import { useWmtsLayers } from '@/api/wmtsLayers';
import { FormActions, FormError, Section, SectionText, WidgetForm } from '@/components/form';
import Spinner from '@/components/Spinner';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { formatTime } from './logbookEntries';

export type OverlayListFormProps = {
  legend: string;
  hint?: string;
  // Lists the WMTS layers too.
  wmtsLayers?: boolean;
  // undefined while loading.
  stored: readonly string[] | undefined;
  loadError: string | null;
  save: (ids: string[]) => Promise<void>;
  // A second way to change the list besides saving, such as going back to an
  // inherited one; run like a save, with the draft discarded after it.
  reset?: { label: string; run: () => Promise<void> };
  updatedAt?: string;
  updatedBy?: string;
  history?: { entityType: string; entityId: string };
};

// A list of overlay IDs as checkboxes of the tile server's overlays (and the
// WMTS layers), saved as a whole. IDs no longer listed are kept until
// unchecked.
export function OverlayListForm({
  legend,
  hint,
  wmtsLayers = false,
  stored,
  loadError,
  save,
  reset,
  updatedAt,
  updatedBy,
  history,
}: OverlayListFormProps) {
  const { overlays, error: overlaysError } = useOverlays();
  const wmts = useWmtsLayers();
  const { openWidget } = useWidgetWindows();
  const readOnly = useReadOnly();
  // null: unchanged, the stored list shows.
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Without the whole list, the IDs missing from it would show as gone.
  const listError =
    (overlaysError && `Overlays: ${overlaysError}`) ||
    (wmtsLayers && wmts.error && `WMTS layers: ${wmts.error}`);
  if (listError) {
    return (
      <Section legend={legend}>
        <FormError error={listError} onClose={() => undefined} />
      </Section>
    );
  }
  if (!overlays || (wmtsLayers && wmts.loading) || (!stored && !loadError)) {
    return <Spinner compact />;
  }
  const listed = [...overlays.overlays, ...(wmtsLayers ? wmts.items : [])];
  if (!overlays.enabled && listed.length === 0) {
    return (
      <Section legend={legend}>
        <SectionText>
          <span className="muted">The API has no tile server, so there are no overlays.</span>
        </SectionText>
      </Section>
    );
  }

  const current = stored ?? [];
  const selected = draft ?? current;
  const listedIds = new Set(listed.map((o) => o.id));
  const gone = selected.filter((id) => !listedIds.has(id));
  const dirty =
    draft !== null &&
    (draft.length !== current.length || draft.some((id) => !current.includes(id)));

  const toggle = (overlayId: string, on: boolean) =>
    setDraft(on ? [...selected, overlayId] : selected.filter((x) => x !== overlayId));

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      setDraft(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || draft === null) return;
    void run(() => save(draft));
  };

  return (
    <WidgetForm onSubmit={submit}>
      <Section legend={legend} disabled={readOnly || busy || loadError !== null}>
        {hint && (
          <SectionText>
            <span className="muted">{hint}</span>
          </SectionText>
        )}
        {listed.length === 0 && gone.length === 0 && (
          <SectionText>
            <span className="muted">There are no overlays.</span>
          </SectionText>
        )}
        {listed.map((o) => (
          <label key={o.id} className="row" title={o.description || undefined}>
            <input
              type="checkbox"
              checked={selected.includes(o.id)}
              onChange={(e) => toggle(o.id, e.target.checked)}
            />
            {o.name || o.id}
            {o.description && <span className="muted">{o.description}</span>}
          </label>
        ))}
        {gone.map((overlayId) => (
          <label key={overlayId} className="row">
            <input type="checkbox" checked onChange={() => toggle(overlayId, false)} />
            <span className="muted">{overlayId} (no longer available)</span>
          </label>
        ))}
      </Section>
      <FormActions
        submitLabel="Save"
        busy={busy}
        canSubmit={dirty && !readOnly}
        dirty={dirty}
        onDiscard={() => setDraft(null)}
        extra={
          reset && (
            <button
              type="button"
              className="btn"
              disabled={busy || readOnly}
              onClick={() => void run(reset.run)}
            >
              {reset.label}
            </button>
          )
        }
        aside={
          updatedAt && (
            <span className="muted">
              {formatTime(updatedAt)} · {updatedBy}{' '}
              {history && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => openWidget('AuditLog', history)}
                >
                  History
                </button>
              )}
            </span>
          )
        }
      />
      <FormError error={error ?? loadError} onClose={() => setError(null)} />
    </WidgetForm>
  );
}
