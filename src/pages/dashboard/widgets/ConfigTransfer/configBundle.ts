import {
  type AaoRule,
  type AaoRuleInput,
  aaoRulesApi,
  aaoRulesPath,
  type AaoSettings,
  aaoSettingsApi,
  aaoSettingsPath,
  type AaoSubstitution,
  aaoSubstitutionsApi,
  aaoSubstitutionsPath,
  type UnitType,
  unitTypesApi,
  unitTypesPath,
} from '@/api/aao';
import {
  fileTypesApi,
  fileTypesPath,
  type CatalogEntry,
  type FileType,
  type LogbookType,
  logbookTypesApi,
  logbookTypesPath,
  type MissionType,
  type MissionTypeGroup,
  missionTypeGroupsApi,
  missionTypeGroupsPath,
  missionTypesApi,
  missionTypesPath,
  type MissionScope,
  scopesApi,
  scopesPath,
} from '@/api/catalogs';
import { request } from '@/api/client';
import { fetchGroups, groupsPath } from '@/api/directory';
import {
  type ExportTemplate,
  exportTemplatesApi,
  exportTemplatesPath,
} from '@/api/exportTemplates';
import {
  type BackupInstance,
  backupInstancesApi,
  backupInstancesPath,
  backupStatusPath,
} from '@/api/backup';
import { requestAll } from '@/api/list';
import {
  type MapSettings,
  mapSettingsApi,
  type MapSettingsInput,
  mapSettingsPath,
  type MapStyle,
  mapStylesApi,
  mapStylesPath,
} from '@/api/maps';
import {
  fetchWmtsLayers,
  type WmtsLayer,
  type WmtsLayerInput,
  wmtsLayersApi,
  wmtsLayersPath,
} from '@/api/wmtsLayers';
import {
  fetchGroupPermissions,
  groupPermissionsApi,
  groupPermissionsPath,
} from '@/api/permissions';
import {
  type Workflow,
  type WorkflowCatalog,
  type WorkflowGraph,
  workflowsApi,
  workflowsPath,
} from '@/api/workflows';

// The admins' configuration of one API as a JSON file, to move it to another
// instance or keep a copy. Entries are named, never identified by ID, as IDs
// differ between instances: an import matches by name (ignoring case),
// creates what is missing and updates what differs. It never renames or
// deletes. Workflows name logbook types instead of giving their IDs, and
// permissions name their directory group. Backup servers leave out their
// tokens, which the API never returns: an import updates the ones that exist
// and skips the rest. AAO rules name their mission type by group and type,
// and rules and substitutions their unit types by name.

export const bundleFormat = 'universam-config';
// 2: mission types are objects with a description. 3: the AAO sections. 4: the
// WMTS layers.
export const bundleVersion = 4;

export const sections = [
  { key: 'mission_types', label: 'Mission types' },
  { key: 'unit_types', label: 'Unit types' },
  { key: 'aao_rules', label: 'AAO rules' },
  { key: 'aao_substitutions', label: 'AAO substitutions' },
  { key: 'aao_settings', label: 'AAO settings' },
  { key: 'logbook_types', label: 'Logbook types' },
  { key: 'file_types', label: 'File types' },
  { key: 'scopes', label: 'Scopes' },
  { key: 'map_styles', label: 'Map styles' },
  { key: 'wmts_layers', label: 'WMTS layers' },
  { key: 'map_settings', label: 'Map defaults' },
  { key: 'export_templates', label: 'Export templates' },
  { key: 'workflows', label: 'Workflows' },
  { key: 'backup_instances', label: 'Backup servers' },
  { key: 'permissions', label: 'Group permissions' },
] as const;

export type SectionKey = (typeof sections)[number]['key'];

export const sectionLabel = (key: SectionKey) => sections.find((s) => s.key === key)!.label;

// Version 1 files name a type only; importing one keeps its description.
export type BundleMissionType = string | { name: string; description: string };
export type BundleMissionTypeGroup = { name: string; types: BundleMissionType[] };
export type BundleMapStyle = { name: string; url: string; is_default: boolean };
export type BundleBackupInstance = { name: string; url: string; jobs: string[] };
export type BundleTemplate = { name: string; source: string };
export type BundleWorkflow = { name: string; enabled: boolean; graph: WorkflowGraph };
export type BundlePermissions = { group: string; permissions: string[] };
export type BundleUnitType = { name: string; function_code: string; description: string };
export type BundleMissionTypeRef = { group: string; type: string };
export type BundleAaoRule = {
  mission_type: BundleMissionTypeRef;
  max_distance_m: number | null;
  description: string;
  items: { unit_type: string; count: number }[];
};
// rule null: a global substitution.
export type BundleAaoSubstitution = {
  rule: BundleMissionTypeRef | null;
  unit_type: string;
  substitute: string;
  priority: number;
};

// Functional permissions (granted to user functions) and the names an older
// API used (missions.closed.*, patients.archive.view).
const notForGroups = (name: string) =>
  /^(missions|patients|units)\.(view|edit|manage)$/.test(name) ||
  name.startsWith('missions.closed.') ||
  name === 'patients.archive.view';

// A section left out is not part of the file and not touched by an import.
export type ConfigBundle = {
  format: typeof bundleFormat;
  version: number;
  exported_at: string;
  mission_types?: BundleMissionTypeGroup[];
  unit_types?: BundleUnitType[];
  aao_rules?: BundleAaoRule[];
  aao_substitutions?: BundleAaoSubstitution[];
  aao_settings?: { proposable_statuses: number[] };
  logbook_types?: string[];
  file_types?: string[];
  scopes?: string[];
  map_styles?: BundleMapStyle[];
  wmts_layers?: WmtsLayerInput[];
  // default_overlays are IDs of the tile server; the WMTS layers among them,
  // whose IDs differ between instances, are named in default_wmts_layers.
  // It and proposed_downloads are absent from files of an SPA older than them.
  map_settings?: {
    default_overlays: string[];
    default_wmts_layers?: string[];
    proposed_downloads?: string[];
  };
  export_templates?: BundleTemplate[];
  workflows?: BundleWorkflow[];
  backup_instances?: BundleBackupInstance[];
  permissions?: BundlePermissions[];
};

const fold = (s: string) => s.trim().toLocaleLowerCase();
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
const names = (entries: readonly CatalogEntry[]) => entries.map((e) => e.name).toSorted();
// A mission type's key in the maps below: its group and name, folded.
const typeKey = (group: string, type: string) => `${fold(group)}\u0000${fold(type)}`;
const typeLabel = (t: BundleMissionTypeRef) => `${t.group.trim()} / ${t.type.trim()}`;

// A layer without its ID and metadata.
const wmtsInput = (l: WmtsLayerInput): WmtsLayerInput => ({
  name: l.name,
  description: l.description,
  capabilities_url: l.capabilities_url,
  layer: l.layer,
  tile_url: l.tile_url,
  tile_size: l.tile_size,
  min_zoom: l.min_zoom,
  max_zoom: l.max_zoom,
  bounds: {
    west: l.bounds.west,
    south: l.bounds.south,
    east: l.bounds.east,
    north: l.bounds.north,
  },
  attribution: l.attribution,
});

// The WMTS layers among overlay IDs, and the other IDs.
function splitOverlays(
  ids: readonly string[] | undefined,
  layers: readonly WmtsLayer[],
): [WmtsLayer[], string[]] {
  const byId = new Map(layers.map((l) => [l.id, l]));
  return [
    (ids ?? []).flatMap((id) => byId.get(id) ?? []),
    (ids ?? []).filter((id) => !byId.has(id)),
  ];
}

// --- What the API holds ---

// Loaded fresh for every export and import plan, so neither works from a stale
// copy. The workflow catalog says which node parameters name logbook types.
type Current = {
  missionTypeGroups: MissionTypeGroup[];
  missionTypes: MissionType[];
  logbookTypes: LogbookType[];
  fileTypes: FileType[];
  scopes: MissionScope[];
  mapStyles: MapStyle[];
  wmtsLayers: WmtsLayer[];
  mapSettings: MapSettings | null;
  templates: ExportTemplate[];
  workflows: Workflow[];
  workflowCatalog: WorkflowCatalog | null;
  backupInstances: BackupInstance[];
  unitTypes: UnitType[];
  aaoRules: AaoRule[];
  aaoSubstitutions: AaoSubstitution[];
  aaoSettings: AaoSettings | null;
  // Group name, folded → ID and the permissions it holds.
  groups: Map<string, { id: string; name: string; permissions: string[] }>;
};

const needs = (wanted: ReadonlySet<SectionKey>, ...keys: SectionKey[]) =>
  keys.some((k) => wanted.has(k));

async function loadCurrent(wanted: ReadonlySet<SectionKey>): Promise<Current> {
  const none = Promise.resolve([]);
  const [
    missionTypeGroups,
    missionTypes,
    logbookTypes,
    fileTypes,
    scopes,
    mapStyles,
    wmtsLayers,
    mapSettings,
    templates,
    workflows,
    workflowCatalog,
    backupInstances,
    groups,
    unitTypes,
    aaoRules,
    aaoSubstitutions,
    aaoSettings,
  ] = await Promise.all([
    needs(wanted, 'mission_types', 'aao_rules', 'aao_substitutions')
      ? requestAll<MissionTypeGroup>(missionTypeGroupsPath, 'mission_type_groups')
      : none,
    needs(wanted, 'mission_types', 'aao_rules', 'aao_substitutions')
      ? requestAll<MissionType>(missionTypesPath, 'mission_types')
      : none,
    needs(wanted, 'logbook_types', 'workflows')
      ? requestAll<LogbookType>(logbookTypesPath, 'logbook_types')
      : none,
    needs(wanted, 'file_types') ? requestAll<FileType>(fileTypesPath, 'file_types') : none,
    needs(wanted, 'scopes') ? requestAll<MissionScope>(scopesPath, 'scopes') : none,
    needs(wanted, 'map_styles') ? requestAll<MapStyle>(mapStylesPath, 'map_styles') : none,
    needs(wanted, 'wmts_layers', 'map_settings') ? fetchWmtsLayers(wmtsLayersPath) : none,
    needs(wanted, 'map_settings') ? request<MapSettings>(mapSettingsPath) : Promise.resolve(null),
    needs(wanted, 'export_templates')
      ? requestAll<ExportTemplate>(exportTemplatesPath, 'export_templates')
      : none,
    needs(wanted, 'workflows') ? requestAll<Workflow>(workflowsPath, 'workflows') : none,
    needs(wanted, 'workflows')
      ? request<WorkflowCatalog>(`${workflowsPath}/catalog`)
      : Promise.resolve(null),
    needs(wanted, 'backup_instances')
      ? requestAll<BackupInstance>(backupInstancesPath, 'backup_instances')
      : none,
    needs(wanted, 'permissions') ? loadGroupPermissions() : Promise.resolve(new Map()),
    needs(wanted, 'unit_types', 'aao_rules', 'aao_substitutions')
      ? requestAll<UnitType>(unitTypesPath, 'unit_types')
      : none,
    needs(wanted, 'aao_rules', 'aao_substitutions')
      ? requestAll<AaoRule>(aaoRulesPath, 'aao_rules')
      : none,
    needs(wanted, 'aao_substitutions')
      ? requestAll<AaoSubstitution>(aaoSubstitutionsPath, 'aao_substitutions')
      : none,
    needs(wanted, 'aao_settings') ? request<AaoSettings>(aaoSettingsPath) : Promise.resolve(null),
  ]);
  return {
    missionTypeGroups,
    missionTypes,
    logbookTypes,
    fileTypes,
    scopes,
    mapStyles,
    wmtsLayers,
    mapSettings,
    templates,
    workflows,
    workflowCatalog,
    backupInstances,
    groups,
    unitTypes,
    aaoRules,
    aaoSubstitutions,
    aaoSettings,
  };
}

async function loadGroupPermissions(): Promise<Current['groups']> {
  const groups = await fetchGroups(groupsPath);
  const entries = await Promise.all(
    groups.map(async (g) => ({
      id: g.id,
      name: g.name,
      permissions: (await fetchGroupPermissions(groupPermissionsPath(g.id))).toSorted(),
    })),
  );
  return new Map(entries.map((e) => [fold(e.name), e]));
}

// --- Workflows: logbook type IDs ↔ names ---

// The parameter names per node kind that hold a logbook type ID.
function logbookTypeParams(catalog: WorkflowCatalog | null): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const node of catalog?.nodes ?? []) {
    const params = node.params.filter((p) => p.type === 'logbook_type').map((p) => p.name);
    if (params.length > 0) out.set(node.kind, params);
  }
  return out;
}

// Replaces each logbook type parameter's value by what map returns for it;
// map throws for a value it cannot translate.
function mapLogbookTypes(
  graph: WorkflowGraph,
  params: Map<string, string[]>,
  map: (value: string) => string,
): WorkflowGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      const keys = params.get(n.kind);
      if (!keys || !n.params) return n;
      const p = { ...n.params };
      for (const k of keys) {
        if (typeof p[k] === 'string' && p[k] !== '') p[k] = map(p[k]);
      }
      return { ...n, params: p };
    }),
  };
}

// Keys sorted, so equal graphs compare equal however the API ordered them.
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x !== undefined)
      .toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${stableJson(x)}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

// A graph as the file holds it: logbook types by name. An ID the catalog no
// longer lists stays an ID, which an import then reports.
function portableGraph(c: Current, graph: WorkflowGraph): WorkflowGraph {
  const byId = new Map(c.logbookTypes.map((t) => [t.id, t.name]));
  return mapLogbookTypes(graph, logbookTypeParams(c.workflowCatalog), (id) => byId.get(id) ?? id);
}

// --- AAO: IDs ↔ names ---

// Mission type ID → group and name; undefined for one that is gone.
function missionTypeRefs(c: Current): Map<string, BundleMissionTypeRef> {
  const groups = new Map(c.missionTypeGroups.map((g) => [g.id, g.name]));
  return new Map(
    c.missionTypes.flatMap((t) => {
      const group = groups.get(t.group_id);
      return group === undefined ? [] : [[t.id, { group, type: t.name }] as const];
    }),
  );
}

// A rule as the file holds it; undefined when its mission type or a unit
// type is gone.
function portableRule(
  rule: AaoRule,
  types: ReadonlyMap<string, BundleMissionTypeRef>,
  unitTypes: ReadonlyMap<string, string>,
): BundleAaoRule | undefined {
  const mission_type = types.get(rule.mission_type_id);
  const items = rule.items.map((i) => ({
    unit_type: unitTypes.get(i.unit_type_id),
    count: i.count,
  }));
  if (!mission_type || items.some((i) => i.unit_type === undefined)) return undefined;
  return {
    mission_type,
    max_distance_m: rule.max_distance_m,
    description: rule.description,
    items: items as BundleAaoRule['items'],
  };
}

const sameRule = (a: BundleAaoRule, b: BundleAaoRule) =>
  a.max_distance_m === b.max_distance_m &&
  a.description.trim() === b.description.trim() &&
  stableJson(a.items.map((i) => [fold(i.unit_type), i.count])) ===
    stableJson(b.items.map((i) => [fold(i.unit_type), i.count]));

// --- Export ---

export async function exportBundle(wanted: ReadonlySet<SectionKey>): Promise<ConfigBundle> {
  const c = await loadCurrent(wanted);
  const bundle: ConfigBundle = {
    format: bundleFormat,
    version: bundleVersion,
    exported_at: new Date().toISOString(),
  };
  if (wanted.has('mission_types')) {
    bundle.mission_types = c.missionTypeGroups.toSorted(byName).map((g) => ({
      name: g.name,
      types: c.missionTypes
        .filter((t) => t.group_id === g.id)
        .toSorted(byName)
        .map((t) => ({ name: t.name, description: t.description ?? '' })),
    }));
  }
  const unitTypeNames = new Map(c.unitTypes.map((t) => [t.id, t.name]));
  const typeRefs = missionTypeRefs(c);
  const ruleTypes = new Map(c.aaoRules.map((r) => [r.id, typeRefs.get(r.mission_type_id)]));
  if (wanted.has('unit_types')) {
    bundle.unit_types = c.unitTypes
      .toSorted(byName)
      .map(({ name, function_code, description }) => ({ name, function_code, description }));
  }
  if (wanted.has('aao_rules')) {
    bundle.aao_rules = c.aaoRules
      .flatMap((r) => portableRule(r, typeRefs, unitTypeNames) ?? [])
      .toSorted((a, b) => typeLabel(a.mission_type).localeCompare(typeLabel(b.mission_type)));
  }
  if (wanted.has('aao_substitutions')) {
    bundle.aao_substitutions = c.aaoSubstitutions.flatMap((s) => {
      const rule = s.rule_id === null ? null : ruleTypes.get(s.rule_id);
      const unit_type = unitTypeNames.get(s.unit_type_id);
      const substitute = unitTypeNames.get(s.substitute_id);
      if (rule === undefined || unit_type === undefined || substitute === undefined) return [];
      return [{ rule, unit_type, substitute, priority: s.priority }];
    });
  }
  if (wanted.has('aao_settings')) {
    bundle.aao_settings = {
      proposable_statuses: (c.aaoSettings?.proposable_statuses ?? []).toSorted((a, b) => a - b),
    };
  }
  if (wanted.has('logbook_types')) bundle.logbook_types = names(c.logbookTypes);
  if (wanted.has('file_types')) bundle.file_types = names(c.fileTypes);
  if (wanted.has('scopes')) bundle.scopes = names(c.scopes);
  if (wanted.has('map_styles')) {
    bundle.map_styles = c.mapStyles
      .toSorted(byName)
      .map(({ name, url, is_default }) => ({ name, url, is_default }));
  }
  if (wanted.has('wmts_layers')) bundle.wmts_layers = c.wmtsLayers.map(wmtsInput);
  if (wanted.has('map_settings')) {
    const [layers, overlays] = splitOverlays(c.mapSettings?.default_overlays, c.wmtsLayers);
    bundle.map_settings = {
      default_overlays: overlays,
      default_wmts_layers: layers.map((l) => l.name),
      proposed_downloads: c.mapSettings?.proposed_downloads ?? [],
    };
  }
  if (wanted.has('export_templates')) {
    bundle.export_templates = c.templates.toSorted(byName).map(({ name, source }) => ({
      name,
      source,
    }));
  }
  if (wanted.has('backup_instances')) {
    bundle.backup_instances = c.backupInstances
      .toSorted(byName)
      .map(({ name, url, jobs }) => ({ name, url, jobs }));
  }
  if (wanted.has('workflows')) {
    bundle.workflows = c.workflows.toSorted(byName).map((w) => ({
      name: w.name,
      enabled: w.enabled,
      graph: portableGraph(c, w.graph),
    }));
  }
  if (wanted.has('permissions')) {
    bundle.permissions = [...c.groups.values()]
      .toSorted(byName)
      .filter((g) => g.permissions.length > 0)
      .map((g) => ({ group: g.name, permissions: g.permissions }));
  }
  return bundle;
}

export function bundleFileName(date = new Date()) {
  return `universam-config-${date.toISOString().slice(0, 10)}.json`;
}

// --- Reading a file ---

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString);

// Checks the shape of every section the file holds; throws naming each problem.
export function parseBundle(text: string): ConfigBundle {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('The file is not JSON');
  }
  if (!isObject(data) || data.format !== bundleFormat) {
    throw new Error('The file is not a TMD-SPA configuration export');
  }
  if (typeof data.version !== 'number' || data.version > bundleVersion) {
    throw new Error(
      `Unsupported version ${String(data.version)}; this app reads up to ${bundleVersion}`,
    );
  }

  const problems: string[] = [];
  const list = (key: SectionKey, item: (v: unknown) => boolean) => {
    const v = data[key];
    if (v === undefined) return;
    if (!Array.isArray(v)) problems.push(`${key} is not a list`);
    else {
      v.forEach((x, i) => {
        if (!item(x)) problems.push(`${key}[${i}] is invalid`);
      });
    }
  };
  const named = (x: unknown): x is Record<string, unknown> =>
    isObject(x) && isString(x.name) && x.name.trim() !== '';

  const missionType = (t: unknown) => isString(t) || (named(t) && isString(t.description));
  list('mission_types', (x) => named(x) && Array.isArray(x.types) && x.types.every(missionType));
  list('logbook_types', (x) => isString(x) && x.trim() !== '');
  list('file_types', (x) => isString(x) && x.trim() !== '');
  list('scopes', (x) => isString(x) && x.trim() !== '');
  list(
    'map_styles',
    (x) =>
      named(x) &&
      isString(x.url) &&
      (x.is_default === undefined || typeof x.is_default === 'boolean'),
  );
  const finite = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  list(
    'wmts_layers',
    (x) =>
      named(x) &&
      [x.description, x.capabilities_url, x.layer, x.tile_url, x.attribution].every(isString) &&
      [x.tile_size, x.min_zoom, x.max_zoom].every(finite) &&
      isObject(x.bounds) &&
      [x.bounds.west, x.bounds.south, x.bounds.east, x.bounds.north].every(finite),
  );
  list('export_templates', (x) => named(x) && isString(x.source));
  list(
    'workflows',
    (x) =>
      named(x) &&
      typeof x.enabled === 'boolean' &&
      isObject(x.graph) &&
      Array.isArray(x.graph.nodes) &&
      Array.isArray(x.graph.edges),
  );
  list('backup_instances', (x) => named(x) && isString(x.url) && isStringList(x.jobs));
  list('permissions', (x) => isObject(x) && isString(x.group) && isStringList(x.permissions));
  const typeRef = (x: unknown) => isObject(x) && isString(x.group) && isString(x.type);
  const count = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
  list('unit_types', (x) => named(x) && isString(x.function_code) && isString(x.description));
  list(
    'aao_rules',
    (x) =>
      isObject(x) &&
      typeRef(x.mission_type) &&
      (x.max_distance_m === null ||
        (typeof x.max_distance_m === 'number' && x.max_distance_m > 0)) &&
      isString(x.description) &&
      Array.isArray(x.items) &&
      x.items.every((i) => isObject(i) && isString(i.unit_type) && count(i.count)),
  );
  list(
    'aao_substitutions',
    (x) =>
      isObject(x) &&
      (x.rule === null || typeRef(x.rule)) &&
      isString(x.unit_type) &&
      isString(x.substitute) &&
      count(x.priority),
  );
  if (
    data.aao_settings !== undefined &&
    !(
      isObject(data.aao_settings) &&
      Array.isArray(data.aao_settings.proposable_statuses) &&
      data.aao_settings.proposable_statuses.every(count)
    )
  ) {
    problems.push('aao_settings is invalid');
  }
  if (
    data.map_settings !== undefined &&
    !(
      isObject(data.map_settings) &&
      isStringList(data.map_settings.default_overlays) &&
      (data.map_settings.default_wmts_layers === undefined ||
        isStringList(data.map_settings.default_wmts_layers)) &&
      (data.map_settings.proposed_downloads === undefined ||
        isStringList(data.map_settings.proposed_downloads))
    )
  ) {
    problems.push('map_settings is invalid');
  }
  if (problems.length > 0) throw new Error(`Invalid file: ${problems.join('; ')}`);
  return data as ConfigBundle;
}

export const bundleSections = (b: ConfigBundle): SectionKey[] =>
  sections.map((s) => s.key).filter((k) => b[k] !== undefined);

// --- Import ---

// What an import does, step by step, in this order: catalogs first, as
// workflows name logbook types the same import may create.
export type ImportStep = {
  section: SectionKey;
  kind: 'create' | 'update';
  label: string;
  run: (ctx: ImportContext) => Promise<void>;
};

// An entry the file names that the import leaves alone, and why.
export type ImportSkip = { section: SectionKey; label: string; reason: string };

export type ImportPlan = {
  steps: ImportStep[];
  skipped: ImportSkip[];
  unchanged: Partial<Record<SectionKey, number>>;
};

// Filled in by the steps for the ones after them.
type ImportContext = {
  // Group name, folded → ID, of the mission type groups.
  missionTypeGroups: Map<string, string>;
  // Name, folded → ID.
  logbookTypes: Map<string, string>;
  // typeKey → ID.
  missionTypes: Map<string, string>;
  // Name, folded → ID.
  unitTypes: Map<string, string>;
  // The mission type's typeKey → the rule's ID.
  aaoRules: Map<string, string>;
  // Name, folded → ID.
  wmtsLayers: Map<string, string>;
};

export async function planImport(
  bundle: ConfigBundle,
  wanted: ReadonlySet<SectionKey>,
): Promise<{ plan: ImportPlan; context: ImportContext }> {
  const c = await loadCurrent(wanted);
  const steps: ImportStep[] = [];
  const skipped: ImportSkip[] = [];
  const unchanged: ImportPlan['unchanged'] = {};
  const same = (section: SectionKey) => (unchanged[section] = (unchanged[section] ?? 0) + 1);
  const context: ImportContext = {
    missionTypeGroups: new Map(c.missionTypeGroups.map((g) => [fold(g.name), g.id])),
    logbookTypes: new Map(c.logbookTypes.map((t) => [fold(t.name), t.id])),
    missionTypes: new Map(),
    unitTypes: new Map(c.unitTypes.map((t) => [fold(t.name), t.id])),
    aaoRules: new Map(),
    wmtsLayers: new Map(c.wmtsLayers.map((l) => [fold(l.name), l.id])),
  };
  const typeRefs = missionTypeRefs(c);
  for (const [id, t] of typeRefs) context.missionTypes.set(typeKey(t.group, t.type), id);
  for (const r of c.aaoRules) {
    const t = typeRefs.get(r.mission_type_id);
    if (t) context.aaoRules.set(typeKey(t.group, t.type), r.id);
  }

  if (wanted.has('mission_types') && bundle.mission_types) {
    const existing = new Map(c.missionTypes.map((t) => [`${t.group_id}\u0000${fold(t.name)}`, t]));
    const seenGroups = new Set<string>();
    for (const g of bundle.mission_types) {
      const groupName = g.name.trim();
      const key = fold(groupName);
      if (seenGroups.has(key)) continue;
      seenGroups.add(key);
      const groupId = context.missionTypeGroups.get(key);
      if (groupId === undefined) {
        steps.push({
          section: 'mission_types',
          kind: 'create',
          label: `group “${groupName}”`,
          run: async (ctx) => {
            const created = await missionTypeGroupsApi.create({ name: groupName });
            ctx.missionTypeGroups.set(key, created.id);
          },
        });
      } else same('mission_types');
      const seenTypes = new Set<string>();
      for (const raw of g.types) {
        const name = (isString(raw) ? raw : raw.name).trim();
        const description = isString(raw) ? null : raw.description.trim();
        if (name === '' || seenTypes.has(fold(name))) continue;
        seenTypes.add(fold(name));
        const current =
          groupId === undefined ? undefined : existing.get(`${groupId}\u0000${fold(name)}`);
        if (current) {
          if (description === null || description === (current.description ?? '')) {
            same('mission_types');
          } else {
            steps.push({
              section: 'mission_types',
              kind: 'update',
              label: `“${groupName} / ${current.name}” description`,
              run: async () => {
                await missionTypesApi.patch(current.id, { description });
              },
            });
          }
          continue;
        }
        steps.push({
          section: 'mission_types',
          kind: 'create',
          label: `“${groupName} / ${name}”`,
          run: async (ctx) => {
            const id = ctx.missionTypeGroups.get(key);
            if (id === undefined) throw new Error(`group “${groupName}” was not created`);
            const created = await missionTypesApi.create({
              name,
              group_id: id,
              description: description ?? '',
            });
            ctx.missionTypes.set(typeKey(groupName, name), created.id);
          },
        });
      }
    }
  }

  const catalog = (
    section: 'logbook_types' | 'file_types' | 'scopes',
    entries: readonly CatalogEntry[],
    create: (name: string) => Promise<CatalogEntry>,
    onCreated?: (ctx: ImportContext, entry: CatalogEntry) => void,
  ) => {
    const list = bundle[section];
    if (!wanted.has(section) || !list) return;
    const existing = new Set(entries.map((e) => fold(e.name)));
    for (const raw of list) {
      const name = raw.trim();
      if (existing.has(fold(name))) {
        same(section);
        continue;
      }
      existing.add(fold(name));
      steps.push({
        section,
        kind: 'create',
        label: `“${name}”`,
        run: async (ctx) => onCreated?.(ctx, await create(name)),
      });
    }
  };
  catalog(
    'logbook_types',
    c.logbookTypes,
    (name) => logbookTypesApi.create({ name }),
    (ctx, t) => ctx.logbookTypes.set(fold(t.name), t.id),
  );
  catalog('file_types', c.fileTypes, (name) => fileTypesApi.create({ name }));
  catalog('scopes', c.scopes, (name) => scopesApi.create({ name }));

  planAao(bundle, wanted, c, context, steps, skipped, same);

  if (wanted.has('map_styles') && bundle.map_styles) {
    const byNameFolded = new Map(c.mapStyles.map((s) => [fold(s.name), s]));
    // The file's last default wins, as the API keeps only one.
    const defaultName = bundle.map_styles.findLast((s) => s.is_default)?.name;
    const seen = new Set<string>();
    for (const s of bundle.map_styles) {
      const name = s.name.trim();
      if (seen.has(fold(name))) continue;
      seen.add(fold(name));
      const isDefault = s.name === defaultName;
      const current = byNameFolded.get(fold(name));
      if (!current) {
        steps.push({
          section: 'map_styles',
          kind: 'create',
          label: `“${name}”`,
          run: async () => {
            await mapStylesApi.create({ name, url: s.url, is_default: isDefault });
          },
        });
        continue;
      }
      // A style the file does not mark default stays default here.
      const patch = {
        ...(current.url !== s.url && { url: s.url }),
        ...(isDefault && !current.is_default && { is_default: true }),
      };
      if (Object.keys(patch).length === 0) same('map_styles');
      else {
        steps.push({
          section: 'map_styles',
          kind: 'update',
          label: `“${current.name}”`,
          run: async () => {
            await mapStylesApi.patch(current.id, patch);
          },
        });
      }
    }
  }

  if (wanted.has('wmts_layers') && bundle.wmts_layers) {
    const byNameFolded = new Map(c.wmtsLayers.map((l) => [fold(l.name), l]));
    const seen = new Set<string>();
    for (const raw of bundle.wmts_layers) {
      // Only the known fields, as the API refuses others.
      const input = { ...wmtsInput(raw), name: raw.name.trim() };
      const key = fold(input.name);
      if (seen.has(key)) continue;
      seen.add(key);
      const current = byNameFolded.get(key);
      if (!current) {
        steps.push({
          section: 'wmts_layers',
          kind: 'create',
          label: `“${input.name}”`,
          run: async (ctx) => {
            ctx.wmtsLayers.set(key, (await wmtsLayersApi.create(input)).id);
          },
        });
        continue;
      }
      const patch = { ...input, name: current.name };
      if (stableJson(patch) === stableJson(wmtsInput(current))) same('wmts_layers');
      else {
        steps.push({
          section: 'wmts_layers',
          kind: 'update',
          label: `“${current.name}”`,
          run: async () => {
            await wmtsLayersApi.patch(current.id, patch);
          },
        });
      }
    }
  }

  if (wanted.has('backup_instances') && bundle.backup_instances) {
    const byNameFolded = new Map(c.backupInstances.map((b) => [fold(b.name), b]));
    const seen = new Set<string>();
    for (const b of bundle.backup_instances) {
      const name = b.name.trim();
      if (seen.has(fold(name))) continue;
      seen.add(fold(name));
      const current = byNameFolded.get(fold(name));
      if (!current) {
        skipped.push({
          section: 'backup_instances',
          label: `“${name}”`,
          reason: 'needs its API token: add it under Admin → Backup Servers',
        });
        continue;
      }
      const patch = {
        ...(current.url !== b.url.trim() && { url: b.url.trim() }),
        ...(current.jobs.join('\n') !== b.jobs.join('\n') && { jobs: b.jobs }),
      };
      if (Object.keys(patch).length === 0) same('backup_instances');
      else {
        steps.push({
          section: 'backup_instances',
          kind: 'update',
          label: `“${current.name}”`,
          run: async () => {
            await backupInstancesApi.patch(current.id, patch);
          },
        });
      }
    }
  }

  if (wanted.has('map_settings') && bundle.map_settings) {
    const sortedSet = (ids: readonly string[]) => [...new Set(ids)].toSorted();
    const list = (ids: readonly string[]) => (ids.length === 0 ? 'none' : ids.join(', '));
    const want = sortedSet(bundle.map_settings.default_overlays);
    const [haveLayers, haveOverlays] = splitOverlays(c.mapSettings?.default_overlays, c.wmtsLayers);
    const have = sortedSet(haveOverlays);
    // By name; a file without them leaves them as they are.
    const coming = new Set(context.wmtsLayers.keys());
    if (wanted.has('wmts_layers')) bundle.wmts_layers?.forEach((l) => coming.add(fold(l.name)));
    const haveNames = sortedSet(haveLayers.map((l) => fold(l.name)));
    const wantLayers = bundle.map_settings.default_wmts_layers?.filter((name) => {
      if (coming.has(fold(name))) return true;
      skipped.push({
        section: 'map_settings',
        label: `“${name}” on by default`,
        reason: 'there is no WMTS layer of this name',
      });
      return false;
    });
    const wantNames = wantLayers ? sortedSet(wantLayers.map(fold)) : haveNames;
    const layersChange = stableJson(wantNames) !== stableJson(haveNames);
    // A file without the proposal leaves it as it is.
    const wantProposed =
      bundle.map_settings.proposed_downloads && sortedSet(bundle.map_settings.proposed_downloads);
    const haveProposed = sortedSet(c.mapSettings?.proposed_downloads ?? []);
    const patch: Partial<MapSettingsInput> = {};
    const changes: string[] = [];
    const overlaysChange = stableJson(want) !== stableJson(have);
    if (overlaysChange) changes.push(`overlays on by default: ${list(want)}`);
    if (layersChange) changes.push(`WMTS layers on by default: ${list(wantLayers ?? [])}`);
    if (wantProposed && stableJson(wantProposed) !== stableJson(haveProposed)) {
      patch.proposed_downloads = wantProposed;
      changes.push(`overlays proposed for download: ${list(wantProposed)}`);
    }
    if (changes.length === 0) same('map_settings');
    else {
      steps.push({
        section: 'map_settings',
        kind: 'update',
        label: changes.join('; '),
        run: async (ctx) => {
          if (overlaysChange || layersChange) {
            const ids = wantNames.map((name) => {
              const id = ctx.wmtsLayers.get(name);
              if (id === undefined) throw new Error(`WMTS layer “${name}” was not created`);
              return id;
            });
            patch.default_overlays = [...want, ...ids];
          }
          await mapSettingsApi.patch(patch);
        },
      });
    }
  }

  if (wanted.has('export_templates') && bundle.export_templates) {
    const byNameFolded = new Map(c.templates.map((t) => [fold(t.name), t]));
    const seen = new Set<string>();
    for (const t of bundle.export_templates) {
      const name = t.name.trim();
      if (seen.has(fold(name))) continue;
      seen.add(fold(name));
      const current = byNameFolded.get(fold(name));
      if (!current) {
        steps.push({
          section: 'export_templates',
          kind: 'create',
          label: `“${name}”`,
          run: async () => {
            await exportTemplatesApi.create({ name, source: t.source });
          },
        });
      } else if (current.source === t.source) same('export_templates');
      else {
        steps.push({
          section: 'export_templates',
          kind: 'update',
          label: `“${current.name}”`,
          run: async () => {
            await exportTemplatesApi.patch(current.id, { source: t.source });
          },
        });
      }
    }
  }

  if (wanted.has('workflows') && bundle.workflows) {
    const params = logbookTypeParams(c.workflowCatalog);
    const byNameFolded = new Map(c.workflows.map((w) => [fold(w.name), w]));
    // Logbook types the file names that neither exist nor are created by
    // this import.
    const coming = new Set(context.logbookTypes.keys());
    if (wanted.has('logbook_types'))
      for (const n of bundle.logbook_types ?? []) coming.add(fold(n));
    const seen = new Set<string>();
    for (const w of bundle.workflows) {
      const name = w.name.trim();
      if (seen.has(fold(name))) continue;
      seen.add(fold(name));
      const missing = new Set<string>();
      mapLogbookTypes(w.graph, params, (n) => {
        if (!coming.has(fold(n))) missing.add(n);
        return n;
      });
      if (missing.size > 0) {
        skipped.push({
          section: 'workflows',
          label: `“${name}”`,
          reason: `names logbook types that do not exist: ${[...missing].join(', ')}`,
        });
        continue;
      }
      const resolve = (ctx: ImportContext) =>
        mapLogbookTypes(w.graph, params, (n) => {
          const id = ctx.logbookTypes.get(fold(n));
          if (id === undefined) throw new Error(`logbook type “${n}” was not created`);
          return id;
        });
      const current = byNameFolded.get(fold(name));
      if (!current) {
        steps.push({
          section: 'workflows',
          kind: 'create',
          label: `“${name}”`,
          run: async (ctx) => {
            await workflowsApi.create({ name, enabled: w.enabled, graph: resolve(ctx) });
          },
        });
      } else if (
        current.enabled === w.enabled &&
        stableJson(portableGraph(c, current.graph)) === stableJson(w.graph)
      ) {
        same('workflows');
      } else {
        steps.push({
          section: 'workflows',
          kind: 'update',
          label: `“${current.name}”`,
          run: async (ctx) => {
            await workflowsApi.patch(current.id, { enabled: w.enabled, graph: resolve(ctx) });
          },
        });
      }
    }
  }

  if (wanted.has('permissions') && bundle.permissions) {
    for (const p of bundle.permissions) {
      const group = c.groups.get(fold(p.group));
      if (!group) {
        skipped.push({
          section: 'permissions',
          label: `group “${p.group}”`,
          reason: 'not in the directory (or without members)',
        });
        continue;
      }
      // Groups hold personal permissions only: functional ones belong to user
      // functions, and files of older versions name retired ones.
      const want = [...new Set(p.permissions)].filter((n) => !notForGroups(n)).toSorted();
      if (stableJson(want) === stableJson(group.permissions)) {
        same('permissions');
        continue;
      }
      steps.push({
        section: 'permissions',
        kind: 'update',
        label: `group “${group.name}”: ${want.length === 0 ? 'none' : want.join(', ')}`,
        run: async () => {
          await groupPermissionsApi.replace(group.id, want);
        },
      });
    }
  }

  return { plan: { steps, skipped, unchanged }, context };
}

// Unit types, then rules (after mission types), then substitutions (after
// both), then the settings. What the same import creates counts as there.
function planAao(
  bundle: ConfigBundle,
  wanted: ReadonlySet<SectionKey>,
  c: Current,
  context: ImportContext,
  steps: ImportStep[],
  skipped: ImportSkip[],
  same: (section: SectionKey) => void,
) {
  const unitTypesComing = new Set(context.unitTypes.keys());
  if (wanted.has('unit_types') && bundle.unit_types) {
    const byNameFolded = new Map(c.unitTypes.map((t) => [fold(t.name), t]));
    const seen = new Set<string>();
    for (const t of bundle.unit_types) {
      const name = t.name.trim();
      if (seen.has(fold(name))) continue;
      seen.add(fold(name));
      unitTypesComing.add(fold(name));
      const function_code = t.function_code.trim();
      const description = t.description.trim();
      const current = byNameFolded.get(fold(name));
      if (!current) {
        steps.push({
          section: 'unit_types',
          kind: 'create',
          label: `“${name}” (${function_code})`,
          run: async (ctx) => {
            const created = await unitTypesApi.create({ name, function_code, description });
            ctx.unitTypes.set(fold(name), created.id);
          },
        });
        continue;
      }
      const patch = {
        ...(current.function_code !== function_code && { function_code }),
        ...(current.description !== description && { description }),
      };
      if (Object.keys(patch).length === 0) same('unit_types');
      else {
        steps.push({
          section: 'unit_types',
          kind: 'update',
          label: `“${current.name}”`,
          run: async () => {
            await unitTypesApi.patch(current.id, patch);
          },
        });
      }
    }
  }

  const typesComing = new Set(context.missionTypes.keys());
  if (wanted.has('mission_types')) {
    for (const g of bundle.mission_types ?? []) {
      for (const t of g.types) typesComing.add(typeKey(g.name, isString(t) ? t : t.name));
    }
  }
  const missingUnitTypes = (names: string[]) => [
    ...new Set(names.filter((n) => !unitTypesComing.has(fold(n)))),
  ];
  const unitTypeId = (ctx: ImportContext, name: string) => {
    const id = ctx.unitTypes.get(fold(name));
    if (id === undefined) throw new Error(`unit type “${name}” was not created`);
    return id;
  };

  const rulesComing = new Set(context.aaoRules.keys());
  if (wanted.has('aao_rules') && bundle.aao_rules) {
    const unitTypeNames = new Map(c.unitTypes.map((t) => [t.id, t.name]));
    const refs = missionTypeRefs(c);
    const current = new Map(
      c.aaoRules.flatMap((r) => {
        const p = portableRule(r, refs, unitTypeNames);
        return p
          ? [[typeKey(p.mission_type.group, p.mission_type.type), { rule: r, p }] as const]
          : [];
      }),
    );
    const seen = new Set<string>();
    for (const r of bundle.aao_rules) {
      const key = typeKey(r.mission_type.group, r.mission_type.type);
      const label = `“${typeLabel(r.mission_type)}”`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!typesComing.has(key)) {
        skipped.push({ section: 'aao_rules', label, reason: 'its mission type does not exist' });
        continue;
      }
      const missing = missingUnitTypes(r.items.map((i) => i.unit_type));
      if (missing.length > 0) {
        skipped.push({
          section: 'aao_rules',
          label,
          reason: `names unit types that do not exist: ${missing.join(', ')}`,
        });
        continue;
      }
      rulesComing.add(key);
      const input = (ctx: ImportContext): AaoRuleInput => {
        const missionTypeId = ctx.missionTypes.get(key);
        if (missionTypeId === undefined) throw new Error(`mission type ${label} was not created`);
        return {
          mission_type_id: missionTypeId,
          max_distance_m: r.max_distance_m,
          description: r.description.trim(),
          items: r.items.map((i) => ({
            unit_type_id: unitTypeId(ctx, i.unit_type),
            count: i.count,
          })),
        };
      };
      const existing = current.get(key);
      const ruleId = context.aaoRules.get(key);
      if (existing && sameRule(existing.p, r)) same('aao_rules');
      else if (ruleId !== undefined) {
        steps.push({
          section: 'aao_rules',
          kind: 'update',
          label,
          run: async (ctx) => {
            await aaoRulesApi.replace(ruleId, input(ctx));
          },
        });
      } else {
        steps.push({
          section: 'aao_rules',
          kind: 'create',
          label,
          run: async (ctx) => {
            const created = await aaoRulesApi.create(input(ctx));
            ctx.aaoRules.set(key, created.id);
          },
        });
      }
    }
  }

  if (wanted.has('aao_substitutions') && bundle.aao_substitutions) {
    const unitTypeNames = new Map(c.unitTypes.map((t) => [t.id, t.name]));
    const ruleKeys = new Map([...context.aaoRules].map(([k, id]) => [id, k]));
    const subKey = (rule: string | null, unitType: string, substitute: string) =>
      `${rule ?? ''}\u0001${fold(unitType)}\u0001${fold(substitute)}`;
    const current = new Map(
      c.aaoSubstitutions.flatMap((s) => {
        const rule = s.rule_id === null ? null : ruleKeys.get(s.rule_id);
        const u = unitTypeNames.get(s.unit_type_id);
        const sub = unitTypeNames.get(s.substitute_id);
        if (rule === undefined || u === undefined || sub === undefined) return [];
        return [[subKey(rule, u, sub), s] as const];
      }),
    );
    const seen = new Set<string>();
    for (const s of bundle.aao_substitutions) {
      const rule = s.rule === null ? null : typeKey(s.rule.group, s.rule.type);
      const key = subKey(rule, s.unit_type, s.substitute);
      if (seen.has(key)) continue;
      seen.add(key);
      const label = `${s.unit_type.trim()} → ${s.substitute.trim()} (${s.rule === null ? 'global' : typeLabel(s.rule)})`;
      if (rule !== null && !rulesComing.has(rule)) {
        skipped.push({ section: 'aao_substitutions', label, reason: 'its rule does not exist' });
        continue;
      }
      const missing = missingUnitTypes([s.unit_type, s.substitute]);
      if (missing.length > 0) {
        skipped.push({
          section: 'aao_substitutions',
          label,
          reason: `names unit types that do not exist: ${missing.join(', ')}`,
        });
        continue;
      }
      const existing = current.get(key);
      if (existing?.priority === s.priority) {
        same('aao_substitutions');
        continue;
      }
      const input = (ctx: ImportContext) => {
        const ruleId = rule === null ? null : ctx.aaoRules.get(rule);
        if (ruleId === undefined) throw new Error(`the rule of ${label} was not created`);
        return {
          rule_id: ruleId,
          unit_type_id: unitTypeId(ctx, s.unit_type),
          substitute_id: unitTypeId(ctx, s.substitute),
          priority: s.priority,
        };
      };
      steps.push({
        section: 'aao_substitutions',
        kind: existing ? 'update' : 'create',
        label,
        run: async (ctx) => {
          if (existing) await aaoSubstitutionsApi.replace(existing.id, input(ctx));
          else await aaoSubstitutionsApi.create(input(ctx));
        },
      });
    }
  }

  if (wanted.has('aao_settings') && bundle.aao_settings) {
    const want = [...new Set(bundle.aao_settings.proposable_statuses)].toSorted((a, b) => a - b);
    const have = (c.aaoSettings?.proposable_statuses ?? []).toSorted((a, b) => a - b);
    if (stableJson(want) === stableJson(have)) same('aao_settings');
    else {
      steps.push({
        section: 'aao_settings',
        kind: 'update',
        label: `proposable statuses: ${want.join(', ')}`,
        run: async () => {
          await aaoSettingsApi.replace(want);
        },
      });
    }
  }
}

// Runs every step even after one failed; returns the failures.
export async function runImport(
  plan: ImportPlan,
  context: ImportContext,
  onProgress?: (done: number) => void,
): Promise<{ step: ImportStep; error: string }[]> {
  const failures: { step: ImportStep; error: string }[] = [];
  let done = 0;
  for (const step of plan.steps) {
    try {
      await step.run(context);
    } catch (err) {
      failures.push({ step, error: (err as Error).message });
    }
    onProgress?.(++done);
  }
  return failures;
}

// The resource paths an import of these sections may change.
export const sectionPaths: Record<SectionKey, string[]> = {
  mission_types: [missionTypeGroupsPath, missionTypesPath],
  unit_types: [unitTypesPath],
  aao_rules: [aaoRulesPath],
  aao_substitutions: [aaoSubstitutionsPath],
  aao_settings: [aaoSettingsPath],
  logbook_types: [logbookTypesPath],
  file_types: [fileTypesPath],
  scopes: [scopesPath],
  map_styles: [mapStylesPath],
  wmts_layers: [wmtsLayersPath],
  map_settings: [mapSettingsPath],
  export_templates: [exportTemplatesPath],
  workflows: [workflowsPath],
  backup_instances: [backupInstancesPath, backupStatusPath],
  permissions: [groupsPath],
};
