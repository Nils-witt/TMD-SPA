import { type FormEvent, useState } from 'react';
import {
  aaoSettingsApi,
  aaoSettingsPath,
  proposableStatusChoices,
  useAaoSettings,
} from '@/api/aao';
import { useReadOnly } from '@/api/connectivity';
import { useResourceCache } from '@/api/resource';
import { fmsStatusLabels } from '@/api/units';
import {
  FormActions,
  FormError,
  Section,
  SectionHeading,
  SectionText,
  sectionStack,
  WidgetForm,
} from '@/components/form';
import Spinner from '@/components/Spinner';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import AaoSubstitutions from '../AaoRules/AaoSubstitutions';
import FmsBadge from '../shared/FmsBadge';
import { formatTime } from '../shared/logbookEntries';

// The AAO's global part: which FMS statuses make a unit proposable, and the
// substitutions every rule tries after its own.
function AaoSettingsWidget() {
  const { settings, error: loadError } = useAaoSettings();
  const cache = useResourceCache();
  const { openWidget } = useWidgetWindows();
  const readOnly = useReadOnly();
  // null: unchanged, the stored statuses show.
  const [draft, setDraft] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (settings === undefined && loadError === null) return <Spinner compact />;

  const shown = draft ?? settings?.proposable_statuses ?? [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || busy) return;
    setBusy(true);
    try {
      cache.put(aaoSettingsPath, await aaoSettingsApi.replace(draft.toSorted((a, b) => a - b)));
      setDraft(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={sectionStack}>
      <WidgetForm onSubmit={(e) => void submit(e)}>
        <Section legend="Proposable statuses">
          <SectionText>
            <span className="muted">
              Only units with one of these FMS statuses are proposed. Units on a mission never are.
            </span>
          </SectionText>
          {proposableStatusChoices.map((code) => (
            <label key={code} className="row">
              <input
                type="checkbox"
                checked={shown.includes(code)}
                disabled={readOnly || busy}
                onChange={(e) =>
                  setDraft(e.target.checked ? [...shown, code] : shown.filter((c) => c !== code))
                }
              />
              <FmsBadge code={code} />
              <span>{fmsStatusLabels[code]}</span>
            </label>
          ))}
          {shown.length === 0 && (
            <SectionText>
              <span className="muted">With none checked, no unit is proposed.</span>
            </SectionText>
          )}
          {settings?.updated_at && (
            <SectionText>
              <span className="muted">
                Changed {formatTime(settings.updated_at)} by {settings.updated_by}
              </span>
            </SectionText>
          )}
        </Section>
        <FormActions
          submitLabel="Save"
          busy={busy}
          canSubmit={!readOnly && draft !== null}
          dirty={draft !== null}
          onDiscard={() => setDraft(null)}
          extra={
            <button
              type="button"
              className="btn"
              onClick={() => openWidget('AuditLog', { entityType: 'aao_settings' })}
            >
              History
            </button>
          }
        />
        <FormError error={error ?? loadError} onClose={() => setError(null)} />
      </WidgetForm>
      <div>
        <SectionHeading>Global substitutions</SectionHeading>
        <SectionText>
          <span className="muted">
            Every rule tries these after its own.{' '}
            <button type="button" className="btn" onClick={() => openWidget('AaoRules')}>
              AAO rules…
            </button>{' '}
            <button type="button" className="btn" onClick={() => openWidget('UnitTypes')}>
              Unit types…
            </button>
          </span>
        </SectionText>
        <AaoSubstitutions ruleId={null} />
      </div>
    </div>
  );
}

export default AaoSettingsWidget;
