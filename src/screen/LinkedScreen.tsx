import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { useInstanceListSync } from '@/api/instances';
import { updateInstances } from '@/api/instanceSwitch';
import { isOverlaysKey } from '@/api/maps';
import { overlayGrant } from '@/api/overlayGrant';
import { useResourceCache } from '@/api/resource';
import type { ScreenLayout, ScreenLink, ScreenSelf } from '@/api/screens';
import { ServiceUrlsSync } from '@/api/serviceUrls';
import { type Session, SessionContext } from '@/app/session';
import { WidgetWindowContext } from '@/components/widgetWindow/widgetWindowContext';
import CatalogProvider from '@/data/CatalogProvider';
import MissionsProvider from '@/data/MissionsProvider';
import SelectedMissionProvider from '@/data/SelectedMissionProvider';
import SelectedScopeProvider from '@/data/SelectedScopeProvider';
import { WidgetDashboard } from '@/pages/dashboard/Dashboard';
import { DashboardContext } from '@/pages/dashboard/dashboardContext';
import type { LayoutItem } from '@/pages/dashboard/layout';
import { blockChanges } from './blockChanges';
import { ScreenLinkContext } from './screenLink';
import styles from './Screen.module.scss';

const refuse = () => Promise.reject(new Error('A screen has no user.'));

// What the widgets ask about the caller: a session in the link's scope with
// the link's permissions, and no user.
function screenSessionOf(self: ScreenSelf, link: ScreenLink): Session {
  const session = {
    id: '',
    username: self.name,
    function: { id: '', name: 'Screen' },
    scope: link.scope,
    uhs: null,
    user_agent: '',
    created_at: link.linked_at,
    last_seen: link.linked_at,
  };
  return {
    mode: 'oidc',
    session,
    principal: {
      sub: `screen:${self.id}`,
      name: self.name,
      groups: [],
      admin: false,
      permissions: { personal: [], functional: self.permissions },
      session,
      views: null,
    },
    switchSession: refuse,
    logout: refuse,
  };
}

const noWindows = { openWidget: () => 0, closeWidget: () => {} };
const ignore = () => {};

// The picker of the waiting page lists the instances the API knew last.
function InstancesSync() {
  useInstanceListSync(updateInstances);
  return null;
}

function OverlaysSync() {
  const cache = useResourceCache();
  useEffect(() => {
    overlayGrant.onRenewed(() => cache.reloadShown(isOverlaysKey));
    return () => overlayGrant.onRenewed(ignore);
  }, [cache]);
  return null;
}

function LinkedScreen({ self, link }: { self: ScreenSelf; link: ScreenLink }) {
  const session = useMemo(() => screenSessionOf(self, link), [self, link]);
  const { layout, selection } = link.state;
  const missionId = selection?.mission_id ?? null;
  const unitId = selection?.unit_id || null;
  const dashboard = useMemo(
    () => ({ selectedId: missionId, selectedUnitId: unitId, update: ignore }),
    [missionId, unitId],
  );
  return (
    <SessionContext value={session}>
      <ScreenLinkContext value={link}>
        <ServiceUrlsSync />
        <InstancesSync />
        <OverlaysSync />
        <CatalogProvider>
          <SelectedScopeProvider>
            <MissionsProvider>
              <DashboardContext value={dashboard}>
                <SelectedMissionProvider>
                  <WidgetWindowContext value={noWindows}>
                    {layout ? <ScreenDashboard layout={layout} /> : <NoLayout link={link} />}
                  </WidgetWindowContext>
                </SelectedMissionProvider>
              </DashboardContext>
            </MissionsProvider>
          </SelectedScopeProvider>
        </CatalogProvider>
      </ScreenLinkContext>
    </SessionContext>
  );
}

const isItem = (v: unknown): v is LayoutItem =>
  typeof v === 'object' && v !== null && typeof (v as LayoutItem).widget === 'string';

// Numbers the layouts sent (screenSession keeps the object of an unchanged
// one), as a widget reads some options only when it is mounted.
const layoutNumbers = new WeakMap<ScreenLayout, number>();
let layoutCount = 0;

function layoutNumber(layout: ScreenLayout): number {
  let n = layoutNumbers.get(layout);
  if (n === undefined) {
    n = ++layoutCount;
    layoutNumbers.set(layout, n);
  }
  return n;
}

function ScreenDashboard({ layout }: { layout: ScreenLayout }) {
  // The API checks only that widgets is a list.
  const items = useMemo(() => layout.widgets.filter(isItem), [layout]);
  return (
    <LookOnly>
      <WidgetDashboard
        key={layoutNumber(layout)}
        layoutId="screen"
        monitorId="screen"
        items={items}
        editing={false}
        fullWindow
      />
    </LookOnly>
  );
}

// People at the screen can scroll, and pan and zoom the map, nothing else.
function LookOnly({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? blockChanges(ref.current) : undefined), []);
  return (
    <div ref={ref} className={styles.lookOnly}>
      {children}
    </div>
  );
}

const moment = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function NoLayout({ link }: { link: ScreenLink }) {
  return (
    <main className={styles.waiting}>
      <h1 className={styles.label}>
        Linked to {link.scope.id === '' ? 'Default' : link.scope.name}
      </h1>
      <p className={styles.hint}>
        Until {moment.format(new Date(link.expires_at))}. Nothing was sent to this screen yet.
      </p>
    </main>
  );
}

export default LinkedScreen;
