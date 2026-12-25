import { type FormEvent, useId, useRef, useState } from 'react';
import {
  capabilitiesUrl,
  loadCapabilities,
  type WmtsCapabilities,
  type WmtsSource,
} from '@/api/wmts';
import type { WmtsLayer, WmtsLayerInput } from '@/api/wmtsLayers';
import {
  FieldRow,
  FormActions,
  FormError,
  Section,
  SectionText,
  WidgetForm,
} from '@/components/form';

// What the API takes for a text.
const maxText = 1024;

type Choice = { layer: string; source: WmtsSource };

// Loads a server's capabilities, offers its layers and saves the chosen one
// with what a map needs to show it. An existing layer (entry) keeps its
// source unless another one is chosen.
function LayerForm({
  entry,
  save,
  onCancel,
}: {
  entry: WmtsLayer | null;
  save: (input: WmtsLayerInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const id = useId();
  const [url, setUrl] = useState(entry?.capabilities_url ?? '');
  // The capabilities loaded, and the URL they are from.
  const [loaded, setLoaded] = useState<(WmtsCapabilities & { url: string }) | null>(null);
  const [choice, setChoice] = useState<Choice | null>(
    entry && {
      layer: entry.layer,
      source: {
        tile_url: entry.tile_url,
        tile_size: entry.tile_size,
        min_zoom: entry.min_zoom,
        max_zoom: entry.max_zoom,
        bounds: entry.bounds,
      },
    },
  );
  const [name, setName] = useState(entry?.name ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [attribution, setAttribution] = useState(entry?.attribution ?? '');
  const [busy, setBusy] = useState<'load' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // An answer for a URL typed before is dropped.
  const loads = useRef(0);

  const load = async () => {
    const run = ++loads.current;
    setBusy('load');
    setError(null);
    try {
      const from = capabilitiesUrl(url);
      const capabilities = await loadCapabilities(from);
      if (run !== loads.current) return;
      setLoaded({ ...capabilities, url: from });
      // The same layer read anew; else it is chosen from the list.
      const again = capabilities.layers.find((l) => l.identifier === choice?.layer);
      setChoice(again?.source ? { layer: again.identifier, source: again.source } : null);
    } catch (err) {
      if (run !== loads.current) return;
      setLoaded(null);
      setError((err as Error).message);
    } finally {
      if (run === loads.current) setBusy(null);
    }
  };

  const choose = (identifier: string) => {
    const offer = loaded?.layers.find((l) => l.identifier === identifier);
    if (!loaded || !offer?.source) return;
    setChoice({ layer: identifier, source: offer.source });
    // An existing layer keeps the texts an admin gave it.
    if (entry) return;
    setName(offer.title.slice(0, maxText));
    setDescription(offer.description.slice(0, maxText));
    setAttribution(loaded.provider.slice(0, maxText));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !choice) return;
    setBusy('save');
    try {
      await save({
        name: name.trim(),
        description: description.trim(),
        attribution: attribution.trim(),
        capabilities_url: loaded?.url ?? entry?.capabilities_url ?? '',
        layer: choice.layer,
        ...choice.source,
      });
      // Saving keeps the server loaded, to add another of its layers.
      setChoice(null);
      setName('');
      setDescription('');
      setAttribution('');
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  // A URL typed over an existing layer's counts only once it was loaded.
  const urlPending = !loaded && url.trim() !== entry?.capabilities_url;
  const usable = loaded?.layers.filter((l) => l.source) ?? [];
  const unusable = loaded?.layers.filter((l) => !l.source) ?? [];

  return (
    <WidgetForm onSubmit={(e) => void submit(e)}>
      <Section legend={entry ? `Edit “${entry.name}”` : 'New WMTS layer'}>
        <FieldRow id={`${id}-url`} label="WMTS URL" marked>
          <input
            id={`${id}-url`}
            className="grow"
            type="url"
            placeholder="https://"
            value={url}
            title="The address of the server or of its capabilities document"
            onChange={(e) => {
              setUrl(e.target.value);
              // What was loaded belongs to the URL before.
              loads.current++;
              setBusy(null);
              setLoaded(null);
              if (!entry) setChoice(null);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (busy === null && url.trim() !== '') void load();
            }}
            required
          />
          <button
            type="button"
            className="btn"
            disabled={busy !== null || url.trim() === ''}
            onClick={() => void load()}
          >
            {busy === 'load' ? 'Loading…' : 'Load layers'}
          </button>
        </FieldRow>
        {loaded && (
          <FieldRow id={`${id}-layer`} label="Layer" marked>
            <select
              id={`${id}-layer`}
              className="grow"
              value={choice?.layer ?? ''}
              onChange={(e) => choose(e.target.value)}
              required
            >
              <option value="" disabled>
                {usable.length === 0 ? 'No layer a map can show' : 'Choose a layer'}
              </option>
              {usable.map((l) => (
                <option key={l.identifier} value={l.identifier}>
                  {l.title}
                </option>
              ))}
            </select>
          </FieldRow>
        )}
        {unusable.length > 0 && (
          <details>
            <summary className="muted">{unusable.length} layers a map cannot show</summary>
            <ul>
              {unusable.map((l) => (
                <li key={l.identifier}>
                  {l.title}: <span className="muted">{l.problem}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {choice && (
          <>
            <FieldRow id={`${id}-name`} label="Name" marked>
              <input
                id={`${id}-name`}
                className="grow"
                value={name}
                maxLength={maxText}
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
                required
              />
            </FieldRow>
            <FieldRow id={`${id}-description`} label="Description">
              <input
                id={`${id}-description`}
                className="grow"
                value={description}
                maxLength={maxText}
                onChange={(e) => setDescription(e.target.value)}
                autoComplete="off"
              />
            </FieldRow>
            <FieldRow id={`${id}-attribution`} label="Attribution">
              <input
                id={`${id}-attribution`}
                className="grow"
                value={attribution}
                maxLength={maxText}
                title="Shown on the map with the layer. Check the provider's terms of use."
                onChange={(e) => setAttribution(e.target.value)}
                autoComplete="off"
              />
            </FieldRow>
            <SectionText>
              <span className="muted">
                Zoom {choice.source.min_zoom} to {choice.source.max_zoom} · {choice.source.tile_url}
              </span>
            </SectionText>
          </>
        )}
      </Section>
      <FormActions
        submitLabel={entry ? 'Save' : 'Create'}
        busy={busy !== null}
        canSubmit={choice !== null && !urlPending && name.trim() !== ''}
        onDiscard={onCancel}
        discardLabel="Cancel"
      />
      <FormError error={error} onClose={() => setError(null)} />
    </WidgetForm>
  );
}

export default LayerForm;
