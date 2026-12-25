import { hasPermission, useHasPermission, useIsAdmin, useSession } from '../app/session';
import { InfoIcon } from '../components/icons';
import MenuBar from '../components/menu/MenuBar';
import MenuColumns from '../components/menu/MenuColumns';
import MenuGroup from '../components/menu/MenuGroup';
import MenuSeparator from '../components/menu/MenuSeparator';
import AboutProvider from './AboutProvider';
import MissionCloseProvider from './MissionCloseProvider';
import MissionPrintProvider from './MissionPrintProvider';
import NavShortcuts from './NavShortcuts';
import NavMenuItem from './NavMenuItem';
import ScreensMenu from './ScreensMenu';
import TopLevelMenu from './TopLevelMenu';
import ViewMenu from './ViewMenu';
import ChannelIndicator from './actions/ChannelIndicator';
import Clock from './actions/Clock';
import LiveIndicator from './actions/LiveIndicator';
import BackupIndicator from './actions/BackupIndicator';
import ConnectionsIndicator from './actions/ConnectionsIndicator';
import UnitRequestIndicator from './actions/UnitRequestIndicator';
import Fullscreen from './actions/Fullscreen';
import MessageIndicator from './actions/MessageIndicator';
import MessageToasts from './actions/MessageToasts';
import ScopeUsersIndicator from './actions/ScopeUsersIndicator';
import InstanceMenu from './actions/InstanceMenu';
import SessionMenu from './actions/SessionMenu';
import UserMenu from './actions/UserMenu';
import styles from './Nav.module.scss';

const adminMenuPermissions = [
  'catalogs.manage',
  'scopes.manage',
  'uhs.manage',
  'aao.manage',
  'maps.manage',
  'export-templates.manage',
  'workflows.view',
  'backups.view',
  'layouts.manage',
  'audit.view',
  'sessions.view',
];

// Each status indicator on the right keeps its
// own state. The menus follow missioncontroller's, without what the API
// lacks (units, nodes, roles, reopening). Items the caller may not use (by
// permission) are disabled.
function Nav() {
  const admin = useIsAdmin();
  const { principal } = useSession();
  const patients = useHasPermission('patients.view');
  const messages = useHasPermission('messages.view');
  const screens = useHasPermission('screens.control');
  // The Admin menu shows for the admin group and for anyone holding one of
  // the personal permissions of its widgets.
  const adminMenu = admin || adminMenuPermissions.some((p) => hasPermission(principal, p));
  return (
    <MissionCloseProvider>
      <MissionPrintProvider>
        <AboutProvider>
          <NavShortcuts />
          <MenuBar className={styles.bar}>
            <nav className={styles.left} aria-label="Main">
              <TopLevelMenu label="TMD-SPA">
                <NavMenuItem label="About TMD-SPA" action="about" icon={<InfoIcon />} />
                <NavMenuItem label="Storage" widget="Storage" />
                <MenuSeparator />
                <NavMenuItem label="Reload" action="reload" keys="Mod+R" />
                <NavMenuItem label="Responsive View" action="mobileView" />
                <MenuSeparator />
                <NavMenuItem label="Log Out" action="logout" />
              </TopLevelMenu>
              <TopLevelMenu label="Missions">
                <NavMenuItem label="Save Mission" action="saveMission" shortcut="saveMission" />
                <NavMenuItem label="Clear Mission" action="clearMission" shortcut="clearMission" />
                <NavMenuItem label="Close Mission" action="closeMission" shortcut="closeMission" />
                <NavMenuItem
                  label="Intermediate Report"
                  action="printMission"
                  shortcut="printMission"
                />
                <NavMenuItem label="Create Report" action="createReport" />
                <NavMenuItem label="Reports" widget="Reports" />
                <MenuSeparator />
                <NavMenuItem label="Missions" widget="MissionsList" />
                <NavMenuItem label="Mission Archive" widget="MissionArchive" />
                <NavMenuItem label="Mission Details" widget="MissionDetails" />
                <NavMenuItem label="Active Missions" widget="ActiveMissions" />
                <NavMenuItem label="Map" widget="Map" />
                <NavMenuItem label="Scope Map Defaults" widget="ScopeMapDefaults" />
                {patients && (
                  <>
                    <MenuSeparator />
                    <NavMenuItem label="Patients in Mission" widget="MissionPatients" />
                    <NavMenuItem label="Patients in UHS" widget="UhsPatients" />
                    <NavMenuItem label="Patients" widget="Patients" />
                  </>
                )}
              </TopLevelMenu>
              <TopLevelMenu label="Units">
                <NavMenuItem label="Unit Status" widget="UnitStatus" />
                <NavMenuItem label="Unit Requests" widget="UnitRequests" />
                <NavMenuItem label="Unit Scopes" widget="UnitScopes" />
                <MenuSeparator />
                <NavMenuItem label="Units in Mission" widget="MissionUnits" />
                <NavMenuItem label="Proposed Units" widget="ProposedUnits" />
                <NavMenuItem label="Add Unit" widget="AddUnit" />
              </TopLevelMenu>
              <TopLevelMenu label="Logbook">
                <NavMenuItem label="New Entry" widget="LogbookForm" shortcut="newLogEntry" />
                <NavMenuItem label="Logbook" widget="Logbook" />
                <NavMenuItem label="Files" widget="FileList" />
                <MenuSeparator />
                <NavMenuItem label="Tasks" widget="Tasks" />
              </TopLevelMenu>
              {messages && (
                <TopLevelMenu label="Messages">
                  <NavMenuItem label="Messages" widget="Messages" shortcut="messages" />
                  <NavMenuItem label="Message Tags" widget="MessageTags" />
                </TopLevelMenu>
              )}
              {adminMenu && (
                <TopLevelMenu label="Admin">
                  <MenuColumns>
                    <MenuGroup label="Access">
                      <NavMenuItem label="Users" widget="Users" />
                      <NavMenuItem label="Groups" widget="Groups" />
                      <NavMenuItem label="Permissions" widget="Permissions" />
                      <NavMenuItem label="User Functions" widget="UserFunctions" />
                      <NavMenuItem label="Sessions" widget="Sessions" />
                      <NavMenuItem label="Scopes" widget="Scopes" />
                      <NavMenuItem label="UHS" widget="Uhs" />
                    </MenuGroup>
                    <MenuGroup label="Catalogs">
                      <NavMenuItem label="Mission Types" widget="MissionTypes" />
                      <NavMenuItem label="Logbook Types" widget="LogbookTypes" />
                      <NavMenuItem label="Text Blocks" widget="TextBlocks" />
                      <NavMenuItem label="File Types" widget="FileTypes" />
                      <NavMenuItem label="Medical Categories" widget="MedicalCategories" />
                    </MenuGroup>
                    <MenuGroup label="AAO">
                      <NavMenuItem label="Unit Types" widget="UnitTypes" />
                      <NavMenuItem label="AAO Rules" widget="AaoRules" />
                      <NavMenuItem label="AAO Settings" widget="AaoSettings" />
                    </MenuGroup>
                    <MenuGroup label="Messages">
                      <NavMenuItem label="Message Settings" widget="MessageSettings" />
                      <NavMenuItem label="Message Tags" widget="MessageTags" />
                      <NavMenuItem label="Transmission Ways" widget="TransmissionWays" />
                    </MenuGroup>
                    <MenuGroup label="Maps">
                      <NavMenuItem label="Map Defaults" widget="MapAdmin" />
                      <NavMenuItem label="Map Styles" widget="MapStyles" />
                      <NavMenuItem label="WMTS Layers" widget="WmtsLayers" />
                    </MenuGroup>
                    <MenuGroup label="Missions & Reports">
                      <NavMenuItem label="Mission Settings" widget="MissionSettings" />
                      <NavMenuItem label="Workflows" widget="Workflows" />
                      <NavMenuItem label="Export Templates" widget="ExportTemplates" />
                    </MenuGroup>
                    <MenuGroup label="Operations">
                      <NavMenuItem label="Service URLs" widget="ServiceUrls" />
                      <NavMenuItem label="Instances" widget="Instances" />
                      <NavMenuItem label="Layouts" widget="Layouts" />
                      <NavMenuItem label="Backup Servers" widget="BackupInstances" />
                      <NavMenuItem label="Backup Status" widget="BackupStatus" />
                      <NavMenuItem label="Import / Export" widget="ConfigTransfer" />
                      <NavMenuItem label="Audit Log" widget="AuditLog" />
                    </MenuGroup>
                  </MenuColumns>
                </TopLevelMenu>
              )}
              {screens && <ScreensMenu />}
              <ViewMenu />
              <TopLevelMenu label="Help">
                <NavMenuItem label="Source Code" href="https://github.com/Nils-witt/TMD-SPA" />
              </TopLevelMenu>
            </nav>
            <div className={styles.right}>
              <LiveIndicator />
              <ConnectionsIndicator />
              <MessageIndicator />
              <UnitRequestIndicator />
              <BackupIndicator />
              <ChannelIndicator />
              <ScopeUsersIndicator />
              <InstanceMenu />
              <SessionMenu />
              <UserMenu />
              <Clock />
              <Fullscreen />
            </div>
          </MenuBar>
          <MessageToasts />
        </AboutProvider>
      </MissionPrintProvider>
    </MissionCloseProvider>
  );
}

export default Nav;
