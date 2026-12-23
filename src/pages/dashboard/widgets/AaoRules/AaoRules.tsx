import { type FormEvent, useId, useState } from 'react';
import {
  type AaoRule,
  type AaoRuleInput,
  aaoRulesApi,
  type UnitType,
  unitTypeName,
} from '@/api/aao';
import type { MissionType } from '@/api/catalogs';
import { useReadOnly } from '@/api/connectivity';
import ConfirmDialog from '@/components/ConfirmDialog';
import {
  FieldRow,
  FormActions,
  FormError,
  Section,
  SectionHeading,
  SectionText,
  sectionStack,
  WidgetForm,
} from '@/components/form';
import { DeleteIcon } from '@/components/icons';
import Spinner from '@/components/Spinner';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { useCatalogs } from '@/data/catalogContext';
import styles from '../shared/CatalogManager.module.scss';
import { formatDistance } from '../shared/distance';
import { formatTime } from '../shared/logbookEntries';
import WidgetActionBar, { WidgetActionSelect } from '../shared/WidgetActionBar';
import { useWidgetState } from '../widgetState';
import type { WidgetProps } from '../widgetOptions';
import AaoSubstitutions from './AaoSubstitutions';

type ItemDraft = { key: number; unitType: string; count: string };
type Draft = { items: ItemDraft[]; maxKm: string; description: string };

const maxItems = 100;
const maxCount = 999;

let nextKey = 0;
const itemDraft = (unitType: string, count: number): ItemDraft => ({
  key: nextKey++,
  unitType,
  count: String(count),
});

const draftOf = (rule: AaoRule | undefined): Draft => ({
  items: rule?.items.map((it) => itemDraft(it.unit_type_id, it.count)) ?? [],
  maxKm: rule?.max_distance_m == null ? '' : String(rule.max_distance_m / 1000),
  description: rule?.description ?? '',
});

const validCount = (c: string) => /^\d{1,3}$/.test(c.trim()) && Number(c) >= 1;

// Kilometers as typed; empty is no limit. The API takes whole meters.
function maxDistanceOf(km: string): number | null | undefined {
  const t = km.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.max(1, Math.round(n * 1000));
}

const ruleSummary = (rule: AaoRule, types: ReadonlyMap<string, UnitType>) =>
  rule.items.map((it) => `${it.count}× ${unitTypeName(types, it.unit_type_id)}`).join(', ');

const parseGroup = (v: unknown) => (typeof v === 'string' ? v : undefined);

// The AAO's rules, one per mission type: the unit types and how many of each
// a mission of the type needs, in the order they are filled, each rule with
// its own substitutions. Option missionTypeId opens that type's rule (Mission
// Types' "AAO rule").
function AaoRulesWidget({ options }: WidgetProps) {
  const { missionTypeGroups, missionTypes, unitTypes, aaoRules } = useCatalogs();
  const optionType = String(options.missionTypeId ?? '');
  const [group, setGroup] = useWidgetState('group', '', parseGroup);
  const [picked, setPicked] = useState<string | null>(null);
  // A window opened again with another type shows that one.
  const [shownOption, setShownOption] = useState(optionType);
  if (shownOption !== optionType) {
    setShownOption(optionType);
    setPicked(null);
  }
  const selectedId = picked ?? optionType;

  const groupName = (id: string) => missionTypeGroups.byId.get(id)?.name ?? '';
  const ruleByType = new Map(aaoRules.items.map((r) => [r.mission_type_id, r]));
  const groups = missionTypeGroups.items.toSorted((a, b) => a.name.localeCompare(b.name));
  const types = missionTypes.items
    .filter((t) => group === '' || t.group_id === group)
    .toSorted(
      (a, b) =>
        groupName(a.group_id).localeCompare(groupName(b.group_id)) || a.name.localeCompare(b.name),
    );
  const selected = missionTypes.byId.get(selectedId);
  const rule = selected && ruleByType.get(selected.id);

  if (missionTypes.loading || aaoRules.loading) return <Spinner compact />;

  return (
    <div className={sectionStack}>
      <WidgetActionBar label="AAO rules">
        <WidgetActionSelect
          aria-label="Mission type group"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          <option value="">All groups</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </WidgetActionSelect>
      </WidgetActionBar>
      <SectionText>
        <span className="muted">
          Each mission type has at most one rule. Pick a type to edit its rule; the proposal for a
          mission uses its type's.
        </span>
      </SectionText>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Group</th>
              <th>Mission type</th>
              <th>Units</th>
              <th>Max distance</th>
            </tr>
          </thead>
          <tbody>
            {types.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  No mission types.
                </td>
              </tr>
            )}
            {types.map((t) => {
              const r = ruleByType.get(t.id);
              return (
                <tr
                  key={t.id}
                  className={t.id === selectedId ? styles.highlight : undefined}
                  tabIndex={0}
                  aria-selected={t.id === selectedId}
                  onClick={() => setPicked(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPicked(t.id);
                    }
                  }}
                >
                  <td>{groupName(t.group_id)}</td>
                  <td>{t.name}</td>
                  <td>
                    {r ? (
                      ruleSummary(r, unitTypes.byId) || <span className="muted">No units</span>
                    ) : (
                      <span className="muted">No rule</span>
                    )}
                  </td>
                  <td>{r?.max_distance_m != null ? formatDistance(r.max_distance_m) : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <FormError
        error={aaoRules.error ?? missionTypes.error}
        onClose={() => void aaoRules.reload()}
      />
      {selected && (
        <RuleEditor
          key={`${selected.id}:${rule?.updated_at ?? ''}`}
          missionType={selected}
          groupName={groupName(selected.group_id)}
          rule={rule}
        />
      )}
    </div>
  );
}

function RuleEditor({
  missionType,
  groupName,
  rule,
}: {
  missionType: MissionType;
  groupName: string;
  rule: AaoRule | undefined;
}) {
  const { unitTypes, aaoRules, aaoSubstitutions } = useCatalogs();
  const { openWidget } = useWidgetWindows();
  const readOnly = useReadOnly();
  const id = useId();
  const [draft, setDraft] = useState(() => draftOf(rule));
  const [dirty, setDirty] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const types = unitTypes.items.toSorted((a, b) => a.name.localeCompare(b.name));
  const used = new Set(draft.items.map((it) => it.unitType));
  const unused = types.filter((t) => !used.has(t.id));
  const maxDistance = maxDistanceOf(draft.maxKm);
  const valid =
    maxDistance !== undefined &&
    draft.items.every((it) => it.unitType !== '' && validCount(it.count));

  const change = (d: Draft) => {
    setDraft(d);
    setDirty(true);
  };
  const setItem = (i: number, it: Partial<ItemDraft>) =>
    change({ ...draft, items: draft.items.map((x, j) => (j === i ? { ...x, ...it } : x)) });
  const move = (i: number, by: -1 | 1) => {
    const items = draft.items.toSpliced(i, 1);
    items.splice(i + by, 0, draft.items[i]!);
    change({ ...draft, items });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || busy || maxDistance === undefined) return;
    const input: AaoRuleInput = {
      mission_type_id: missionType.id,
      max_distance_m: maxDistance,
      description: draft.description.trim(),
      items: draft.items.map((it) => ({ unit_type_id: it.unitType, count: Number(it.count) })),
    };
    setBusy(true);
    try {
      if (rule) await aaoRulesApi.replace(rule.id, input);
      else await aaoRulesApi.create(input);
      // The editor is keyed by updated_at, so the reload shows the saved rule.
      await aaoRules.reload();
      setDirty(false);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const title = groupName ? `${groupName} / ${missionType.name}` : missionType.name;

  return (
    <>
      <WidgetForm onSubmit={(e) => void submit(e)}>
        <Section legend={rule ? `Rule for ${title}` : `New rule for ${title}`}>
          {rule && (
            <SectionText>
              <span className="muted">
                Changed {formatTime(rule.updated_at)} by {rule.updated_by}
              </span>
            </SectionText>
          )}
          {draft.items.length === 0 && (
            <SectionText>
              <span className="muted">No unit types yet: the rule proposes nothing.</span>
            </SectionText>
          )}
          {draft.items.map((it, i) => (
            <div key={it.key} className="row">
              <select
                aria-label={`Unit type ${i + 1}`}
                className="grow"
                value={it.unitType}
                disabled={readOnly || busy}
                required
                onChange={(e) => setItem(i, { unitType: e.target.value })}
              >
                {it.unitType === '' && <option value="">Choose…</option>}
                {types
                  .filter((t) => t.id === it.unitType || !used.has(t.id))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.function_code})
                    </option>
                  ))}
                {it.unitType !== '' && !unitTypes.byId.has(it.unitType) && (
                  <option value={it.unitType}>(deleted)</option>
                )}
              </select>
              <input
                aria-label={`Count of unit type ${i + 1}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={maxCount}
                step={1}
                size={4}
                value={it.count}
                disabled={readOnly || busy}
                required
                onChange={(e) => setItem(i, { count: e.target.value })}
              />
              <button
                type="button"
                className="btn"
                aria-label={`Move unit type ${i + 1} up`}
                title="Move up"
                disabled={readOnly || busy || i === 0}
                onClick={() => move(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="btn"
                aria-label={`Move unit type ${i + 1} down`}
                title="Move down"
                disabled={readOnly || busy || i === draft.items.length - 1}
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Remove unit type ${i + 1}`}
                title="Remove"
                disabled={readOnly || busy}
                onClick={() => change({ ...draft, items: draft.items.filter((_, j) => j !== i) })}
              >
                <DeleteIcon />
              </button>
            </div>
          ))}
          <div className="row">
            <button
              type="button"
              className="btn"
              disabled={readOnly || busy || unused.length === 0 || draft.items.length >= maxItems}
              onClick={() => change({ ...draft, items: [...draft.items, itemDraft('', 1)] })}
            >
              Add unit type
            </button>
            {types.length === 0 && (
              <button type="button" className="btn" onClick={() => openWidget('UnitTypes')}>
                Unit types…
              </button>
            )}
          </div>
          <SectionText>
            <span className="muted">
              The units are proposed in this order, nearest first; a unit counts for one type only.
            </span>
          </SectionText>
          <FieldRow id={`${id}-distance`} label="Max distance (km)">
            <input
              id={`${id}-distance`}
              inputMode="decimal"
              placeholder="No limit"
              value={draft.maxKm}
              disabled={readOnly || busy}
              aria-invalid={maxDistance === undefined}
              onChange={(e) => change({ ...draft, maxKm: e.target.value })}
            />
          </FieldRow>
          <FieldRow id={`${id}-description`} label="Description">
            <textarea
              id={`${id}-description`}
              className="grow"
              rows={2}
              maxLength={2000}
              value={draft.description}
              disabled={readOnly || busy}
              onChange={(e) => change({ ...draft, description: e.target.value })}
            />
          </FieldRow>
        </Section>
        <FormActions
          submitLabel={rule ? 'Save rule' : 'Create rule'}
          busy={busy}
          canSubmit={!readOnly && valid && (dirty || !rule)}
          onDiscard={() => {
            setDraft(draftOf(rule));
            setDirty(false);
          }}
          dirty={dirty}
          extra={
            rule && (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    openWidget('AuditLog', { entityType: 'aao_rules', entityId: rule.id })
                  }
                >
                  History
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={readOnly || busy}
                  onClick={() => setDeleting(true)}
                >
                  Delete rule
                </button>
              </>
            )
          }
        />
        <FormError error={error} onClose={() => setError(null)} />
      </WidgetForm>
      {rule && (
        <div>
          <SectionHeading>Substitutions of this rule</SectionHeading>
          <SectionText>
            <span className="muted">
              Tried before the global ones of AAO Settings.{' '}
              <button type="button" className="btn" onClick={() => openWidget('AaoSettings')}>
                AAO Settings…
              </button>
            </span>
          </SectionText>
          <AaoSubstitutions ruleId={rule.id} />
        </div>
      )}
      {deleting && rule && (
        <ConfirmDialog
          title="Delete AAO rule"
          message={
            <SectionText>
              Delete the rule for “{title}” with its own substitutions? Missions of the type get no
              proposal then.
            </SectionText>
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            try {
              await aaoRulesApi.remove(rule.id);
              await Promise.all([aaoRules.reload(), aaoSubstitutions.reload()]);
            } catch (err) {
              setError((err as Error).message);
            }
            setDeleting(false);
          }}
          onCancel={() => setDeleting(false)}
        />
      )}
    </>
  );
}

export default AaoRulesWidget;
