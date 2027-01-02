import { createContext, use } from 'react';

// GET /api/v1/events: a WebSocket on which the API announces which entity
// types (its table names) changed. It never sends the entities, so the
// resource cache reloads what is shown, with the caller's permissions.
export const eventsPath = '/api/v1/events';

export type ServerEvent =
  | { type: 'ready' }
  | { type: 'changed'; types: string[] }
  // Changes may have been missed: reload everything.
  | { type: 'resync' };

// The API paths showing each entity type. Users and groups show each other's
// memberships.
const typePaths: Record<string, string[]> = {
  users: ['/api/v1/users', '/api/v1/groups'],
  groups: ['/api/v1/groups', '/api/v1/users'],
  user_groups: ['/api/v1/groups', '/api/v1/users'],
  group_permissions: ['/api/v1/groups'],
  mission_type_groups: ['/api/v1/mission-type-groups'],
  mission_types: ['/api/v1/mission-types'],
  logbook_types: ['/api/v1/logbook-types'],
  file_types: ['/api/v1/file-types'],
  // A scope's chat flag; the compose form reloads who can be addressed.
  // A scope's parent decides the map defaults it inherits.
  scopes: ['/api/v1/scopes', '/api/v1/message-receivers', '/api/v1/scope-map-settings'],
  // A function's name, views and message flags (can_receive_messages,
  // always_cc).
  user_functions: ['/api/v1/user-functions', '/api/v1/me/functions', '/api/v1/message-receivers'],
  medical_categories: ['/api/v1/medical-categories'],
  text_blocks: ['/api/v1/text-blocks'],
  // A patient's closed_at follows its missions; the UHS statistics count
  // patients assigned from them.
  missions: ['/api/v1/missions', '/api/v1/patients', '/api/v1/uhs-statistics'],
  log_entries: ['/api/v1/log-entries'],
  log_files: ['/api/v1/log-files'],
  tasks: ['/api/v1/tasks'],
  // A mission's AAO proposal (`/api/v1/missions/{id}/aao-proposal`) counts
  // its assigned units; a patient's transport requests show theirs.
  mission_units: ['/api/v1/mission-units', '/api/v1/missions', '/api/v1/patients'],
  // The API lists only the session scope's units and their status changes,
  // so a unit moved into or out of it changes those lists too.
  unit_scopes: ['/api/v1/unit-scopes', '/api/v1/units'],
  patients: ['/api/v1/patients', '/api/v1/uhs-statistics'],
  patient_missions: ['/api/v1/patients', '/api/v1/uhs-statistics'],
  // An UHS names its user function.
  uhs: ['/api/v1/uhs', '/api/v1/user-functions', '/api/v1/me/functions', '/api/v1/uhs-statistics'],
  // A stay changes the patient and its UHS's patient count.
  patient_uhs: ['/api/v1/patients', '/api/v1/uhs', '/api/v1/uhs-statistics'],
  // A patient's transport request (`…/transport`) is below its path.
  transport_requests: ['/api/v1/patients', '/api/v1/uhs-statistics'],
  // Online only (persist: false); the stream names the type, never content.
  messages: ['/api/v1/messages'],
  // An acknowledgement changes its message.
  message_receivers: ['/api/v1/messages'],
  // A message's tags.
  message_tag_links: ['/api/v1/messages'],
  // Deleting a tag keeps it on messages, which show its name.
  message_tags: ['/api/v1/message-tags'],
  message_settings: ['/api/v1/message-settings'],
  mission_settings: ['/api/v1/mission-settings'],
  // The tactical sketch: shapes and groups are replicated (replica.ts); every
  // change records history and timeline.
  sketch_shapes: ['/api/v1/sketch-shapes'],
  sketch_groups: ['/api/v1/sketch-groups'],
  sketch_history: ['/api/v1/sketch-history'],
  sketch_timeline: ['/api/v1/sketch-timeline'],
  // Deleting a way keeps its name on messages.
  transmission_ways: ['/api/v1/transmission-ways'],
  // The AAO's catalogs, and the proposals made from them (below the mission's
  // path; the units' changes reload them in the widget, not here, as positions
  // change all the time).
  unit_types: ['/api/v1/unit-types', '/api/v1/missions'],
  aao_rules: ['/api/v1/aao-rules', '/api/v1/missions'],
  aao_rule_items: ['/api/v1/aao-rules', '/api/v1/missions'],
  aao_substitutions: ['/api/v1/aao-substitutions', '/api/v1/missions'],
  aao_settings: ['/api/v1/aao-settings', '/api/v1/missions'],
  map_styles: ['/api/v1/map-styles'],
  wmts_layers: ['/api/v1/wmts-layers'],
  // A scope without its own default overlays shows the map settings'.
  map_settings: ['/api/v1/map-settings', '/api/v1/scope-map-settings'],
  scope_map_settings: ['/api/v1/scope-map-settings'],
  service_urls: ['/api/v1/service-urls'],
  instances: ['/api/v1/instances'],
  // An operator's list, and a screen's own state.
  screens: ['/api/v1/screens', '/api/v1/screen'],
  dashboard_layouts: ['/api/v1/layouts'],
  user_preferences: ['/api/v1/me/preferences'],
  export_templates: ['/api/v1/export-templates'],
  reports: ['/api/v1/reports'],
  // A report's shares and signatures.
  report_shared_users: ['/api/v1/reports'],
  report_signatures: ['/api/v1/reports'],
  workflows: ['/api/v1/workflows'],
  backup_instances: ['/api/v1/backup-instances', '/api/v1/backup-status'],
  // Not a table: the units the API follows on the units server, their status
  // changes and the connection to it.
  units: ['/api/v1/units', '/api/v1/connections'],
  // Not a table: the API's connections to its other external services.
  connections: ['/api/v1/connections'],
};

// Every change is recorded there.
const alwaysChanged = ['/api/v1/audit-log'];

const under = (path: string, prefix: string) =>
  path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);

export const everything = () => true;

// Which cached paths may show what changed. A type this version does not know
// (added to the API later) reloads everything.
export function changedPaths(types: string[]): (path: string) => boolean {
  const prefixes = [...alwaysChanged];
  for (const t of types) {
    const paths = typePaths[t];
    if (!paths) return everything;
    prefixes.push(...paths);
  }
  return (path) => prefixes.some((p) => under(path, p));
}

// Child tables whose rows the replica keeps inside their parent's: a rule's
// items are part of the rule.
const replicaParents: Record<string, string> = { aao_rule_items: 'aao_rules' };

// The replica tables (offlineStore.ts) to sync for the changed types.
export const replicaTables = (types: string[]) => types.map((t) => replicaParents[t] ?? t);

// live: the event stream is connected, so what is shown follows changes made
// elsewhere. Starts true, so nothing warns before the first attempt failed.
export type LiveState = { live: boolean };

export const LiveContext = createContext<LiveState | null>(null);

export function useLive(): LiveState {
  const state = use(LiveContext);
  if (!state) throw new Error('useLive outside of EventsProvider');
  return state;
}
