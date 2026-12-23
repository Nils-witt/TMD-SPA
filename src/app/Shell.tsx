import EventsProvider from '@/api/EventsProvider';
import ResourceProvider from '@/api/ResourceProvider';
import { ServiceUrlsSync } from '@/api/serviceUrls';
import { useSession } from '@/app/session';
import OfflineBanner from '@/components/OfflineBanner';
import WidgetWindows from '@/components/widgetWindow/WidgetWindows';
import DataProvider from '@/data/DataProvider';
import SelectedMissionProvider from '@/data/SelectedMissionProvider';
import Nav from '@/nav/Nav';
import Dashboard from '@/pages/dashboard/Dashboard';
import DashboardProvider from '@/pages/dashboard/DashboardProvider';
import LayoutProvider from '@/pages/dashboard/LayoutProvider';
import DashboardTitle from './DashboardTitle';
import InstancesSync from './InstancesSync';
import ProposedDownloadsDialog from './ProposedDownloadsDialog';

function Shell() {
  const { mode } = useSession();
  return (
    <ResourceProvider>
      <EventsProvider mode={mode}>
        <ServiceUrlsSync />
        <InstancesSync />
        <DataProvider>
          <LayoutProvider>
            <DashboardTitle />
            <DashboardProvider>
              <SelectedMissionProvider>
                <WidgetWindows>
                  <Nav />
                  <Dashboard />
                  <OfflineBanner floating />
                  <ProposedDownloadsDialog />
                </WidgetWindows>
              </SelectedMissionProvider>
            </DashboardProvider>
          </LayoutProvider>
        </DataProvider>
      </EventsProvider>
    </ResourceProvider>
  );
}

export default Shell;
