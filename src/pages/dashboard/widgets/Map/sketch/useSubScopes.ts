import { useMemo } from 'react';
import { useSubScopeSketch } from '@/api/sketches';
import { useCatalogs } from '@/data/catalogContext';
import { scopeSubtree } from '@/data/scopeTree';
import type { SubScope, SubScopeRows } from './model';

const noRows: SubScopeRows = { shapes: [], groups: [] };

// The sketches of the session scope's sub scopes and the sub scopes they
// are filed under. Nothing is loaded in Default or a scope without sub
// scopes, nor without sketches.view (canView).
export function useSubScopes(
  scopeId: string | null,
  canView: boolean,
): { rows: SubScopeRows; scopes: readonly SubScope[] } {
  const catalog = useCatalogs().scopes.items;
  const scopes = useMemo(() => {
    if (scopeId === null) return [];
    const below = scopeSubtree(catalog, scopeId);
    return catalog.filter((s) => s.id !== scopeId && below.has(s.id));
  }, [catalog, scopeId]);
  const sub = useSubScopeSketch(canView && scopes.length > 0);
  const shapes = sub.shapes.data;
  const groups = sub.groups.data;
  const rows = useMemo(
    () => (shapes || groups ? { shapes: shapes ?? [], groups: groups ?? [] } : noRows),
    [shapes, groups],
  );
  return { rows, scopes };
}
