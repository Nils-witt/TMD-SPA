import { useEffect } from 'react';
import { useLayoutView } from '@/pages/dashboard/layoutContext';
import { dashboardTitle } from './pageTitle';

/** Keeps the desktop's tab title on the active layout and, when it has
 * several, this window's monitor (none until the window chose one). */
function DashboardTitle() {
  const { active, monitor } = useLayoutView();
  const monitorName = active.monitors.length > 1 ? monitor?.name : undefined;
  useEffect(() => {
    document.title = dashboardTitle(active.name, monitorName);
  }, [active.name, monitorName]);
  return null;
}

export default DashboardTitle;
