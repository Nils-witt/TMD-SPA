import { type FormEvent, useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import {
  missionSettingsApi,
  missionSettingsPath,
  requirableMissionFields,
  type RequirableMissionField,
  useMissionSettings,
} from '@/api/missionSettings';
import { useResourceCache } from '@/api/resource';
import { FormActions, FormError, Section, SectionText, WidgetForm } from '@/components/form';
import Spinner from '@/components/Spinner';
import { formatTime } from '../shared/logbookEntries';

const groups = ['Description', 'Address', 'Destination'] as const;

// The admins' choice of the fields a new mission must have.
function MissionSettingsWidget() {
  const settings = useMissionSettings();
  const cache = useResourceCache();
  const readOnly = useReadOnly();
  // null: unchanged, the stored settings show.
  const [draft, setDraft] = useState<readonly RequirableMissionField[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!settings.data) {
    return settings.error === null ? (
      <Spinner compact />
    ) : (
      <FormError error={settings.error} onClose={() => undefined} />
    );
  }

  const stored = settings.data.required_fields;
  const shown = draft ?? stored;
  const dirty =
    draft !== null &&
    (draft.length !== stored.length || draft.some((field) => !stored.includes(field)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!dirty || busy || readOnly) return;
    setBusy(true);
    try {
      cache.put(missionSettingsPath, await missionSettingsApi.replace(shown));
      setDraft(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <SectionText>
        <span className="muted">
          The fields that must be filled in when a mission is created, in every scope. The occurred
          event always is. Existing missions can still be changed without them.
        </span>
      </SectionText>
      <WidgetForm onSubmit={(e) => void submit(e)}>
        {groups.map((group) => (
          <Section key={group} legend={group} disabled={readOnly || busy}>
            {group === 'Description' && (
              <label className="row">
                <input type="checkbox" checked disabled />
                <span>Occurred event</span>
              </label>
            )}
            {requirableMissionFields
              .filter((f) => f.group === group)
              .map(({ key, label }) => (
                <label key={key} className="row">
                  <input
                    type="checkbox"
                    checked={shown.includes(key)}
                    onChange={(e) =>
                      setDraft(e.target.checked ? [...shown, key] : shown.filter((k) => k !== key))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
          </Section>
        ))}
        <FormActions
          submitLabel="Save"
          busy={busy}
          canSubmit={dirty && !readOnly}
          dirty={dirty}
          onDiscard={() => setDraft(null)}
        />
      </WidgetForm>
      {settings.data.updated_at && (
        <SectionText>
          <span className="muted">
            Changed {formatTime(settings.data.updated_at)} · {settings.data.updated_by}
          </span>
        </SectionText>
      )}
      <FormError error={error} onClose={() => setError(null)} />
    </div>
  );
}

export default MissionSettingsWidget;
