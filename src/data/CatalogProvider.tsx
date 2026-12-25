import { type ReactNode, useMemo } from 'react';
import type {
  FileType,
  LogbookType,
  MissionScope,
  MissionType,
  MissionTypeGroup,
} from '@/api/catalogs';
import type { AaoRule, AaoSubstitution, UnitType } from '@/api/aao';
import { onScreen } from '@/api/screenMode';
import { scopeKey, useTable } from '@/api/replica';
import type { Uhs } from '@/api/uhs';
import { CatalogContext } from './catalogContext';

// Loaded once at sign-in: they change rarely, and only through the admin group.
function CatalogProvider({ children }: { children: ReactNode }) {
  const missionTypeGroups = useTable<MissionTypeGroup>(scopeKey('mission_type_groups'));
  const missionTypes = useTable<MissionType>(scopeKey('mission_types'));
  const logbookTypes = useTable<LogbookType>(scopeKey('logbook_types'));
  const fileTypes = useTable<FileType>(scopeKey('file_types'));
  const scopes = useTable<MissionScope>(scopeKey('scopes'));
  const uhs = useTable<Uhs>(scopeKey('uhs'));
  const unitTypes = useTable<UnitType>(scopeKey('unit_types'));
  // A screen gets no proposals, and the API refuses it their rules.
  const aao = !onScreen();
  const aaoRules = useTable<AaoRule>(aao ? scopeKey('aao_rules') : null);
  const aaoSubstitutions = useTable<AaoSubstitution>(aao ? scopeKey('aao_substitutions') : null);

  const value = useMemo(
    () => ({
      missionTypeGroups,
      missionTypes,
      logbookTypes,
      fileTypes,
      scopes,
      uhs,
      unitTypes,
      aaoRules,
      aaoSubstitutions,
    }),
    [
      missionTypeGroups,
      missionTypes,
      logbookTypes,
      fileTypes,
      scopes,
      uhs,
      unitTypes,
      aaoRules,
      aaoSubstitutions,
    ],
  );

  return <CatalogContext value={value}>{children}</CatalogContext>;
}

export default CatalogProvider;
