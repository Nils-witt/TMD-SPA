import type { Timestamp } from './entity';

// The table names the API records changes for. user_groups entries are
// membership changes, with the user's ID as entity_id; message_tag_links
// entries are tag changes, with the message's.
export const auditEntityTypes = [
  'users',
  'groups',
  'user_groups',
  'missions',
  'mission_settings',
  'mission_type_groups',
  'mission_types',
  'logbook_types',
  'file_types',
  'scopes',
  'instances',
  'medical_categories',
  'text_blocks',
  'uhs',
  'patient_uhs',
  'log_entries',
  'log_files',
  'tasks',
  'map_styles',
  'wmts_layers',
  'messages',
  'message_receivers',
  'message_tag_links',
  'message_tags',
  'message_settings',
  'transmission_ways',
  'unit_types',
  'aao_rules',
  'aao_rule_items',
  'aao_substitutions',
  'aao_settings',
] as const;

export type AuditEntityType = (typeof auditEntityTypes)[number];

export type AuditEntry = {
  id: string;
  occurred_at: Timestamp;
  // Username; `system` for the LDAP sync.
  actor: string;
  entity_type: string;
  entity_id: string;
  // Setting deleted_at is recorded as delete. intermediate_report records
  // that an intermediate report of the mission was made.
  action: 'create' | 'update' | 'delete' | 'intermediate_report';
  // old is null on create, new on delete.
  changes: Record<string, { old: unknown; new: unknown }>;
  // The user function and scope of the session the change was made in
  // (names at the time); null without a session. Absent from older APIs.
  function?: { id: string; name: string } | null;
  scope?: { id: string; name: string } | null;
};

export type AuditLog = { entries: AuditEntry[]; next_before?: string };

// Empty values are left out.
export type AuditQuery = {
  entity_type?: string;
  entity_id?: string;
  actor?: string;
  // The cursor: entries older than this one.
  before?: string;
  limit?: number;
};

export function auditLogPath(q: AuditQuery): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v !== undefined && v !== '') params.set(k, String(v));
  }
  const query = params.toString();
  return query ? `/api/v1/audit-log?${query}` : '/api/v1/audit-log';
}
