import { responsivePaths as p } from '@/responsive/paths';

// The tab title is "<page> - <application> - TMD" in every TMD UI, so tabs of
// the different services can be told apart.
const application = 'SPA';

export const formatDocumentTitle = (page?: string) =>
  [page, application, 'TMD'].filter(Boolean).join(' - ');

// Matched in order, so a static segment (missions/new) comes before the
// parameter it would otherwise match (missions/:id).
const pages: readonly (readonly [RegExp, string])[] = [
  [exact(p.uhs), 'UHS'],
  [exact(p.uhsNewPatient), 'New patient'],
  [new RegExp(`^${p.uhs}/patients/[^/]+/transport$`), 'Transport'],
  [new RegExp(`^${p.uhs}/patients/[^/]+$`), 'Patient'],
  [exact(p.missions), 'Missions'],
  [exact(p.newMission), 'New mission'],
  [new RegExp(`^${p.missions}/[^/]+$`), 'Mission'],
  [exact(p.archive), 'Archive'],
  [exact(p.map), 'Map'],
  [exact(p.reports), 'Reports'],
  [exact(p.messages), 'Messages'],
  [exact(p.newMessage), 'New message'],
  [new RegExp(`^${p.messages}/[^/]+$`), 'Message'],
  [exact(p.settings), 'Settings'],
];

function exact(path: string) {
  return new RegExp(`^${path}$`);
}

/** The browser tab title for a path of the responsive UI; one without a page
 * of its own (such as /m before it redirects) gets "SPA - TMD". */
export function documentTitle(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return formatDocumentTitle(pages.find(([re]) => re.test(path))?.[1]);
}

/** The desktop's tab title names the dashboard layout, and the window's
 * monitor when the layout spans several, as windows on different monitors
 * show different widgets. */
export const dashboardTitle = (layout: string, monitor?: string) =>
  formatDocumentTitle(monitor ? `${layout} (${monitor})` : layout);
