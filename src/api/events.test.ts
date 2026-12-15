import { describe, expect, it } from 'vitest';
import { changedPaths, everything, replicaTables } from './events';

describe('changedPaths', () => {
  it('matches the paths of the changed types and the audit log', () => {
    const changed = changedPaths(['missions']);
    expect(changed('/api/v1/missions')).toBe(true);
    expect(changed('/api/v1/missions?status=active')).toBe(true);
    expect(changed('/api/v1/missions/42')).toBe(true);
    expect(changed('/api/v1/audit-log?before=x')).toBe(true);
    expect(changed('/api/v1/missions-archive')).toBe(false);
    expect(changed('/api/v1/tasks')).toBe(false);
  });

  it('reloads related paths', () => {
    expect(changedPaths(['users'])('/api/v1/groups')).toBe(true);
    expect(changedPaths(['backup_instances'])('/api/v1/backup-status')).toBe(true);
    expect(changedPaths(['patients'])('/api/v1/patients?mission=m1')).toBe(true);
    expect(changedPaths(['patient_missions'])('/api/v1/patients')).toBe(true);
    expect(changedPaths(['missions'])('/api/v1/patients?closed=true')).toBe(true);
    expect(changedPaths(['units'])('/api/v1/connections')).toBe(true);
    // The units lists are of the session's scope.
    expect(changedPaths(['unit_scopes'])('/api/v1/units')).toBe(true);
    expect(changedPaths(['unit_scopes'])('/api/v1/units/status-changes?limit=50')).toBe(true);
    expect(changedPaths(['connections'])('/api/v1/connections')).toBe(true);
    expect(changedPaths(['report_shared_users', 'report_signatures'])('/api/v1/reports/r1')).toBe(
      true,
    );
  });

  it('reloads the AAO proposals of missions on AAO and assignment changes', () => {
    const proposal = '/api/v1/missions/m1/aao-proposal';
    for (const t of [
      'mission_units',
      'unit_types',
      'aao_rules',
      'aao_rule_items',
      'aao_substitutions',
      'aao_settings',
    ]) {
      expect(changedPaths([t])(proposal)).toBe(true);
    }
    expect(changedPaths(['aao_rule_items'])('/api/v1/aao-rules')).toBe(true);
  });

  it('reloads everything for an unknown type', () => {
    expect(changedPaths(['missions', 'new_table'])).toBe(everything);
  });
});

describe('replicaTables', () => {
  it('syncs a rule when its items change', () => {
    expect(replicaTables(['aao_rule_items', 'missions'])).toEqual(['aao_rules', 'missions']);
  });
});
