import { createContext, use } from 'react';
import { type MissionScope, scopeTypeLabels, scopeTypeOf } from '@/api/catalogs';
import { scopeIndent, scopePath, scopeTreeOrder } from './scopeTree';

export const defaultScopeName = 'Default';
export const globalScopeName = 'Global';

// The mission scope of the session; new missions are created in it. null
// is the implicit Default scope (the API's "Global": no scope).
export type SelectedScope = {
  // null for Default.
  scopeId: string | null;
  // null for Default.
  scope: MissionScope | null;
  // Always false: a session works in one scope. Kept for the filters that
  // still ask.
  global: boolean;
  // Whether a mission or unit in this scope (null = Default) is shown: the
  // session's scope or one of its sub scopes.
  matches: (scope: string | null | undefined) => boolean;
};

export const SelectedScopeContext = createContext<SelectedScope | null>(null);

export function useSelectedScope(): SelectedScope {
  const v = use(SelectedScopeContext);
  if (!v) throw new Error('useSelectedScope outside of SelectedScopeProvider');
  return v;
}

// The name the tab's scope is shown by in the pickers.
export function selectedScopeName({ global, scope }: SelectedScope): string {
  if (global) return globalScopeName;
  return scope?.name ?? defaultScopeName;
}

// The tooltip of the session's scope.
export function selectedScopeTitle(sel: SelectedScope): string {
  return `You work in ${selectedScopeName(sel)}; new missions are created there`;
}

// The name a mission's scope ID is shown by: Default for none, the path of
// a sub scope ("Event › Stage"), the ID of a deleted one.
export function scopeName(
  id: string | null | undefined,
  scopes: ReadonlyMap<string, MissionScope>,
): string {
  if (!id) return defaultScopeName;
  return scopePath(scopes, id);
}

// How a scope is offered in a picker: its name and type, so a training or
// testing scope is not taken for a real one. Default has no entry and counts
// as production; pass it as { name }.
export function scopeOptionLabel(scope: { name: string; type?: unknown }): string {
  return `${scope.name} (${scopeTypeLabels[scopeTypeOf(scope)]})`;
}

// In tree order, by name, each sub scope's label indented below its parent;
// Default is offered before them.
export function scopeOptions(
  scopes: readonly MissionScope[],
): { scope: MissionScope; label: string }[] {
  return scopeTreeOrder(scopes).map(({ scope, depth }) => ({
    scope,
    label: scopeIndent(depth) + scopeOptionLabel(scope),
  }));
}
