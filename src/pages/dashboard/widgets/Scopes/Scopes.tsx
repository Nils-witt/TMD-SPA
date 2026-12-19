import { scopesApi } from '@/api/catalogs';
import { useCatalogs } from '@/data/catalogContext';
import CatalogManager from '../shared/CatalogManager';

// Mission scopes as a tree (sub scopes up to 5 levels deep), each with its
// chat flag and type; Default is implicit and not listed (its chat flag is in
// Message Settings).
function ScopesWidget() {
  return (
    <CatalogManager
      noun="scope"
      heading="Scopes"
      entityType="scopes"
      collection={useCatalogs().scopes}
      api={scopesApi}
      chat
      scopeType
      nested
      deleteNote="Missions in it keep it, but it is no longer offered for new missions; tabs that selected it switch to Default. A scope with sub scopes cannot be deleted: delete or move them first."
    />
  );
}

export default ScopesWidget;
