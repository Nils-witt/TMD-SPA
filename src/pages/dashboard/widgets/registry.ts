import { lazy } from 'react';
import { missionStatuses } from '@/api/missions';
import { maxUnitStatusChanges } from '@/api/units';
import { frameCount, frameKeys, windowUnits } from './ActiveMissions/ActiveMissions.ts';
import { defaultStartView } from './Map/startView';
import { missionSorts } from './MissionsList/missionSort';
import { accuracyThresholdOption } from './shared/accuracy';
import { logbookFilterOptions } from './shared/logbookFilterOptions';
import { unitFunctionOption } from './shared/unitFunctionFilter';
import { statisticsWindows } from './UhsStatistics/uhsStatistics';
import type { Widget } from './widget';

const ExampleWidget = lazy(() => import('./Example/Example.tsx'));
const UserFunctionsWidget = lazy(() => import('./UserFunctions/UserFunctions.tsx'));
const SessionsWidget = lazy(() => import('./Sessions/Sessions.tsx'));
const ScreensWidget = lazy(() => import('./Screens/Screens.tsx'));
const MissionsListWidget = lazy(() => import('./MissionsList/MissionsList.tsx'));
const MissionArchiveWidget = lazy(() => import('./MissionArchive/MissionArchive.tsx'));
const MissionDetailsWidget = lazy(() => import('./MissionDetails/MissionDetails.tsx'));
const ActiveMissionsWidget = lazy(() => import('./ActiveMissions/ActiveMissions.tsx'));
const LogbookWidget = lazy(() => import('./Logbook/Logbook.tsx'));
const LogbookFormWidget = lazy(() => import('./LogbookForm/LogbookForm.tsx'));
const FileListWidget = lazy(() => import('./FileList/FileList.tsx'));
const AttachmentViewerWidget = lazy(() => import('./AttachmentViewer/AttachmentViewer.tsx'));
const MissionTypesWidget = lazy(() => import('./MissionTypes/MissionTypes.tsx'));
const LogbookTypesWidget = lazy(() => import('./LogbookTypes/LogbookTypes.tsx'));
const FileTypesWidget = lazy(() => import('./FileTypes/FileTypes.tsx'));
const MedicalCategoriesWidget = lazy(() => import('./MedicalCategories/MedicalCategories.tsx'));
const ScopesWidget = lazy(() => import('./Scopes/Scopes.tsx'));
const UhsWidget = lazy(() => import('./Uhs/Uhs.tsx'));
const AssignUhsWidget = lazy(() => import('./AssignUhs/AssignUhs.tsx'));
const PatientHistoryWidget = lazy(() => import('./PatientHistory/PatientHistory.tsx'));
const UhsPatientsWidget = lazy(() => import('./UhsPatients/UhsPatients.tsx'));
const UhsStatisticsWidget = lazy(() => import('./UhsStatistics/UhsStatistics.tsx'));
const UsersWidget = lazy(() => import('./Users/Users.tsx'));
const GroupsWidget = lazy(() => import('./Groups/Groups.tsx'));
const PermissionsWidget = lazy(() => import('./Permissions/Permissions.tsx'));
const AuditLogWidget = lazy(() => import('./AuditLog/AuditLog.tsx'));
const MapWidget = lazy(() => import('./Map/Map.tsx'));
const MapStylesWidget = lazy(() => import('./MapStyles/MapStyles.tsx'));
const WmtsLayersWidget = lazy(() => import('./WmtsLayers/WmtsLayers.tsx'));
const MapAdminWidget = lazy(() => import('./MapAdmin/MapAdmin.tsx'));
const ScopeMapDefaultsWidget = lazy(() => import('./ScopeMapDefaults/ScopeMapDefaults.tsx'));
const MissionSettingsWidget = lazy(() => import('./MissionSettings/MissionSettings.tsx'));
const MessageSettingsWidget = lazy(() => import('./MessageSettings/MessageSettings.tsx'));
const InstancesWidget = lazy(() => import('./Instances/Instances.tsx'));
const ServiceUrlsWidget = lazy(() => import('./ServiceUrls/ServiceUrls.tsx'));
const MessageTagsWidget = lazy(() => import('./MessageTags/MessageTags.tsx'));
const TextBlocksWidget = lazy(() => import('./TextBlocks/TextBlocks.tsx'));
const TransmissionWaysWidget = lazy(() => import('./TransmissionWays/TransmissionWays.tsx'));
const LayoutsWidget = lazy(() => import('./Layouts/Layouts.tsx'));
const ExportTemplatesWidget = lazy(() => import('./ExportTemplates/ExportTemplates.tsx'));
const WorkflowsWidget = lazy(() => import('./Workflows/Workflows.tsx'));
const BackupStatusWidget = lazy(() => import('./BackupStatus/BackupStatus.tsx'));
const UnitStatusWidget = lazy(() => import('./UnitStatus/UnitStatus.tsx'));
const MissionUnitsWidget = lazy(() => import('./MissionUnits/MissionUnits.tsx'));
const ProposedUnitsWidget = lazy(() => import('./ProposedUnits/ProposedUnits.tsx'));
const UnitTypesWidget = lazy(() => import('./UnitTypes/UnitTypes.tsx'));
const AaoRulesWidget = lazy(() => import('./AaoRules/AaoRules.tsx'));
const AaoSettingsWidget = lazy(() => import('./AaoSettings/AaoSettings.tsx'));
const TasksWidget = lazy(() => import('./Tasks/Tasks.tsx'));
const AddUnitWidget = lazy(() => import('./AddUnit/AddUnit.tsx'));
const UnitRequestsWidget = lazy(() => import('./UnitRequests/UnitRequests.tsx'));
const UnitScopesWidget = lazy(() => import('./UnitScopes/UnitScopes.tsx'));
const BackupInstancesWidget = lazy(() => import('./BackupInstances/BackupInstances.tsx'));
const ConfigTransferWidget = lazy(() => import('./ConfigTransfer/ConfigTransfer.tsx'));
const ReportsWidget = lazy(() => import('./Reports/Reports.tsx'));
const CreateReportWidget = lazy(() => import('./CreateReport/CreateReport.tsx'));
const PdfViewerWidget = lazy(() => import('./PdfViewer/PdfViewer.tsx'));
const MissionPatientsWidget = lazy(() => import('./MissionPatients/MissionPatients.tsx'));
const PatientWidget = lazy(() => import('./Patient/Patient.tsx'));
const LinkPatientWidget = lazy(() => import('./LinkPatient/LinkPatient.tsx'));
const PatientsWidget = lazy(() => import('./Patients/Patients.tsx'));
const MessagesWidget = lazy(() => import('./Messages/Messages.tsx'));
const TokensWidget = lazy(() => import('./Tokens/Tokens.tsx'));
const StorageWidget = lazy(() => import('./Storage/Storage.tsx'));

const Example: Widget = {
  id: 'Example',
  name: 'Example',
  category: 'general',
  description: 'A starting point for new widgets; shares a selection over channels.',
  emits: ['selection'],
  consumes: ['selection'],
  minWidth: 15,
  maxWidth: 120,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 30,
  defaultHeight: 20,
  options: [{ key: 'greeting', label: 'Greeting', type: 'text', default: 'Hello from TMD-SPA' }],
  Component: ExampleWidget,
};

// collapse-<status> sets which sections start collapsed.
const MissionsList: Widget = {
  id: 'MissionsList',
  name: 'Missions',
  screen: true,
  category: 'missions',
  permission: 'missions.view',
  description: 'The active missions, to pick the one to work on.',
  emits: ['selection'],
  consumes: ['selection'],
  minWidth: 10,
  maxWidth: 120,
  minHeight: 2,
  maxHeight: 800,
  defaultWidth: 6,
  defaultHeight: 4,
  options: [
    {
      key: 'sort',
      label: 'Sort by',
      type: 'select',
      default: 'created',
      choices: [...missionSorts],
    },
    { key: 'groupByStatus', label: 'Group by status', type: 'boolean', default: false },
    ...missionStatuses.map((s) => ({
      key: `collapse-${s.value}`,
      label: `Start "${s.label}" collapsed`,
      type: 'boolean' as const,
      default: false,
    })),
    // Closed missions are hidden, and so not loaded, unless asked for.
    ...missionStatuses.map((s) => ({
      key: `hide-${s.value}`,
      label: `Hide "${s.label}"`,
      type: 'boolean' as const,
      default: s.value === 'closed',
    })),
  ],
  Component: MissionsListWidget,
};

// Searches every mission, closed ones included; status is the status filter
// it starts with. Clicking a result selects it.
const MissionArchive: Widget = {
  id: 'MissionArchive',
  name: 'Mission archive',
  category: 'missions',
  permission: 'missions.view',
  description: 'Searches all missions by their fields and lists the matches in a table.',
  emits: ['selection'],
  consumes: ['selection'],
  minWidth: 30,
  maxWidth: 200,
  minHeight: 15,
  maxHeight: 800,
  defaultWidth: 60,
  defaultHeight: 40,
  options: [
    {
      key: 'status',
      label: 'Start with status',
      type: 'select',
      default: '',
      choices: [
        { value: '', label: 'Any' },
        ...missionStatuses.map((s) => ({ value: s.value, label: s.label })),
      ],
    },
  ],
  Component: MissionArchiveWidget,
};

const MissionDetails: Widget = {
  id: 'MissionDetails',
  name: 'Mission',
  screen: true,
  category: 'missions',
  permission: 'missions.view',
  description: 'Shows and edits the selected mission, or creates a new one.',
  emits: ['selection', 'drafts'],
  consumes: ['selection'],
  minWidth: 25,
  maxWidth: 120,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 35,
  defaultHeight: 40,
  Component: MissionDetailsWidget,
};

// Counts the missions active in the last amount units, for up to frameCount
// frames; the first is on by default, the others while their amount is above 0.
const ActiveMissions: Widget = {
  id: 'ActiveMissions',
  name: 'Active missions',
  screen: true,
  category: 'missions',
  permission: 'missions.view',
  description: 'How many missions were active within recent time frames.',
  minWidth: 10,
  maxWidth: 60,
  minHeight: 6,
  maxHeight: 30,
  defaultWidth: 15,
  defaultHeight: 8,
  options: [
    ...Array.from({ length: frameCount }, (_, i) => {
      const n = i + 1;
      const keys = frameKeys(n);
      return [
        {
          key: keys.amount,
          label: n === 1 ? 'Time frame 1' : `Time frame ${n} (0 = off)`,
          type: 'number' as const,
          default: n === 1 ? 24 : 0,
          min: n === 1 ? 1 : 0,
        },
        {
          key: keys.unit,
          label: `Time frame ${n} unit`,
          type: 'select' as const,
          default: 'hours',
          choices: windowUnits.map((u) => ({ value: u.value, label: u.label })),
        },
      ];
    }).flat(),
  ],
  Component: ActiveMissionsWidget,
};

// The filter options set the filters it starts with.
const Logbook: Widget = {
  id: 'Logbook',
  name: 'Logbook',
  screen: true,
  category: 'logbook',
  permission: 'missions.view',
  description: 'The logbook of the selected mission.',
  consumes: ['selection'],
  minWidth: 30,
  maxWidth: 120,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 40,
  defaultHeight: 30,
  options: [
    { key: 'showCreate', label: 'Show the Create action', type: 'boolean', default: true },
    ...logbookFilterOptions,
  ],
  Component: LogbookWidget,
};

// The Logbook widget's Create action opens it in a window.
const LogbookForm: Widget = {
  id: 'LogbookForm',
  name: 'New logbook entry',
  category: 'logbook',
  permission: 'missions.view',
  description: 'Writes a new entry into the selected mission’s logbook.',
  consumes: ['selection'],
  minWidth: 25,
  maxWidth: 80,
  minHeight: 15,
  maxHeight: 60,
  defaultWidth: 35,
  defaultHeight: 20,
  options: [
    { key: 'showMission', label: 'Show the selected mission', type: 'boolean', default: true },
    // Unit Requests sets it to the acknowledged unit, the unit widgets' Log Entry… to theirs.
    { key: 'sender', label: 'Sender', type: 'text', default: '' },
  ],
  Component: LogbookFormWidget,
};

const FileList: Widget = {
  id: 'FileList',
  name: 'Files',
  screen: true,
  category: 'files',
  permission: 'missions.view',
  description: 'The files attached to the selected mission’s logbook.',
  consumes: ['selection'],
  minWidth: 20,
  maxWidth: 120,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 30,
  defaultHeight: 25,
  Component: FileListWidget,
};

// The file lists open it in a window.
const AttachmentViewer: Widget = {
  id: 'AttachmentViewer',
  name: 'Attachment',
  category: 'files',
  permission: 'missions.view',
  description: 'Shows one attached file.',
  minWidth: 20,
  maxWidth: 200,
  minHeight: 10,
  maxHeight: 200,
  defaultWidth: 50,
  defaultHeight: 40,
  windowOnly: true,
  options: [
    { key: 'fileId', label: 'File ID', type: 'text', default: '' },
    { key: 'name', label: 'File name', type: 'text', default: '' },
    { key: 'mediaType', label: 'Media type', type: 'text', default: '' },
  ],
  title: (o) => (o.name === '' ? 'Attachment' : String(o.name)),
  Component: AttachmentViewerWidget,
};

// The stored reports, to create and upload signed; the selected mission is the
// one a new report is made of by default.
const Reports: Widget = {
  id: 'Reports',
  name: 'Reports',
  category: 'files',
  permission: 'missions.view',
  description: 'The mission reports, to create and upload signed.',
  consumes: ['selection'],
  minWidth: 30,
  maxWidth: 160,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 60,
  defaultHeight: 30,
  Component: ReportsWidget,
};

// Missions → Create Report opens it for the selected mission; missionId is
// fixed, so it does not follow the selection.
const CreateReport: Widget = {
  id: 'CreateReport',
  name: 'Create report',
  category: 'files',
  permission: 'missions.edit',
  description: 'Creates a report of one done or closed mission.',
  minWidth: 25,
  maxWidth: 80,
  minHeight: 10,
  maxHeight: 40,
  defaultWidth: 35,
  defaultHeight: 14,
  windowOnly: true,
  options: [{ key: 'missionId', label: 'Mission ID', type: 'text', default: '' }],
  Component: CreateReportWidget,
};

// path is the API path of the PDF (a printed mission or a report); name is
// what Download saves it as.
const PdfViewer: Widget = {
  id: 'PdfViewer',
  name: 'Document',
  category: 'files',
  description: 'Shows one PDF: an intermediate report or a report.',
  minWidth: 20,
  maxWidth: 200,
  minHeight: 10,
  maxHeight: 200,
  defaultWidth: 60,
  defaultHeight: 60,
  windowOnly: true,
  options: [
    { key: 'path', label: 'API path', type: 'text', default: '' },
    // An intermediate report fetched before the window opened (pdfDocuments.ts).
    { key: 'document', label: 'Document', type: 'text', default: '' },
    { key: 'name', label: 'File name', type: 'text', default: '' },
  ],
  title: (o) => (o.name === '' ? 'Document' : String(o.name).replace(/\.pdf$/, '')),
  Component: PdfViewerWidget,
};

// style picks one of the map styles admins configure (see MapStyles); latitude,
// longitude and zoom the start view (left at their defaults: the session
// scope's, set in Scope Map Defaults); show-<status> which missions it shows;
// only-selected shows just the selected one; show-unsaved whether Mission Details' unsaved edits move the pins.
// show-units shows the units server's units at their last known position (only-selected: those
// on the selected mission). The API answers only the session's scope.
// The action bar's Options dialog sets the zoom on selection and turns the
// overlays on and off: the tile server's, and the WMTS layers (see WmtsLayers).
const MapView: Widget = {
  id: 'Map',
  name: 'Map',
  screen: true,
  category: 'map',
  description:
    'Missions and units on a map; click a mission, or a unit on one, to select it. Units with an inaccurate position are marked; a click shows the area they may be in.',
  emits: ['selection'],
  consumes: ['selection', 'drafts'],
  minWidth: 15,
  maxWidth: 200,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 50,
  defaultHeight: 40,
  options: [
    { key: 'style', label: 'Map style', type: 'mapStyle', default: '' },
    // Left at these defaults, the map starts at the session scope's view.
    {
      key: 'latitude',
      label: 'Start latitude',
      type: 'number',
      default: defaultStartView.latitude,
      min: -90,
      max: 90,
    },
    {
      key: 'longitude',
      label: 'Start longitude',
      type: 'number',
      default: defaultStartView.longitude,
      min: -180,
      max: 180,
    },
    {
      key: 'zoom',
      label: 'Start zoom',
      type: 'number',
      default: defaultStartView.zoom,
      min: 0,
      max: 22,
    },
    // The least zoom the map flies to for the selected mission; the widget's
    // Options dialog changes it for that widget.
    {
      key: 'selection-zoom',
      label: 'Zoom on selection',
      type: 'number',
      default: 15,
      min: 0,
      max: 22,
    },
    // Closed missions are not shown, and so not loaded, unless asked for.
    ...missionStatuses.map((s) => ({
      key: `show-${s.value}`,
      label: `Show "${s.label}"`,
      type: 'boolean' as const,
      default: s.value !== 'closed',
    })),
    // Overrides the show-<status> options.
    { key: 'only-selected', label: 'Only the selected mission', type: 'boolean', default: false },
    // A mission's unsaved edits in Mission Details (position, status, title).
    { key: 'show-unsaved', label: 'Show unsaved changes', type: 'boolean', default: true },
    { key: 'show-units', label: 'Show units', type: 'boolean', default: true },
    // Above it a unit is marked; a click on it shows the area it may be in.
    accuracyThresholdOption,
  ],
  Component: MapWidget,
};

// The menu bar's backup status as a widget; readable by every user, like the
// menu bar's indicator.
const BackupStatus: Widget = {
  id: 'BackupStatus',
  name: 'Backup status',
  category: 'general',
  description: 'The jobs of the configured backup servers, with their state and targets.',
  minWidth: 20,
  maxWidth: 160,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 60,
  defaultHeight: 35,
  Component: BackupStatusWidget,
};

// The browser's storage, offline data and map caches included; local to the
// device, so every user may open it.
const Storage: Widget = {
  id: 'Storage',
  name: 'Storage',
  category: 'general',
  description:
    'The browser storage the app uses of what is available, what uses it, and whether it is kept.',
  minWidth: 20,
  maxWidth: 120,
  minHeight: 8,
  maxHeight: 400,
  defaultWidth: 50,
  defaultHeight: 35,
  Component: StorageWidget,
};

const UnitStatus: Widget = {
  id: 'UnitStatus',
  name: 'Unit status',
  screen: true,
  category: 'general',
  permission: 'units.view',
  description: 'The latest FMS status changes of the units, live from the units server.',
  minWidth: 20,
  maxWidth: 160,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 40,
  defaultHeight: 35,
  options: [
    {
      key: 'limit',
      label: 'Number of changes shown',
      type: 'number',
      default: 50,
      min: 1,
      max: maxUnitStatusChanges,
    },
    {
      key: 'unitText',
      label: 'Unit shown as',
      type: 'select',
      default: 'both',
      choices: [
        { value: 'both', label: 'Call sign and name' },
        { value: 'label', label: 'Call sign' },
        { value: 'name', label: 'Name' },
      ],
    },
    unitFunctionOption,
  ],
  Component: UnitStatusWidget,
};

const MissionUnits: Widget = {
  id: 'MissionUnits',
  name: 'Units in mission',
  screen: true,
  category: 'missions',
  permission: 'missions.view',
  description: 'The units assigned to the selected mission, with their live FMS status.',
  consumes: ['selection'],
  minWidth: 20,
  maxWidth: 120,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 30,
  defaultHeight: 25,
  options: [unitFunctionOption],
  Component: MissionUnitsWidget,
};

// The AAO's proposal for the selected mission: per unit type of its rule the
// nearest free units, substitutes and what is missing; assigning needs
// missions.edit.
const ProposedUnits: Widget = {
  id: 'ProposedUnits',
  name: 'Proposed units',
  category: 'missions',
  permission: 'missions.view',
  description:
    'The units the AAO proposes for the selected mission, nearest first, assigned by a double click or all at once. Clicking a unit shows it on the Map.',
  emits: ['selection'],
  consumes: ['selection'],
  minWidth: 20,
  maxWidth: 120,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 30,
  defaultHeight: 30,
  // Above it a unit's distance is marked as unreliable.
  options: [accuracyThresholdOption],
  Component: ProposedUnitsWidget,
};

const Tasks: Widget = {
  id: 'Tasks',
  name: 'Tasks',
  screen: true,
  category: 'missions',
  permission: 'missions.view',
  description:
    'The tasks of the selected mission: create, edit, mark done and archive them; execute the actions of action tasks.',
  consumes: ['selection'],
  minWidth: 20,
  maxWidth: 120,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 30,
  defaultHeight: 25,
  Component: TasksWidget,
};

// Patients need their own permissions; the API keeps them online only.
const MissionPatients: Widget = {
  id: 'MissionPatients',
  name: 'Patients in mission',
  screen: true,
  category: 'missions',
  description:
    'The patients of the selected mission: create, link, edit and delete them, and choose the unit that transports them.',
  consumes: ['selection'],
  permission: 'patients.view',
  minWidth: 20,
  maxWidth: 120,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 35,
  defaultHeight: 30,
  Component: MissionPatientsWidget,
};

// The chat of the session's scope. messageId opens one message (the
// indicator and toasts).
const Messages: Widget = {
  id: 'Messages',
  name: 'Messages',
  screen: true,
  category: 'general',
  description: 'The chat of the scope: inbox, sent and all messages, acknowledge, tag and send.',
  permission: 'messages.view',
  minWidth: 25,
  maxWidth: 120,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 45,
  defaultHeight: 36,
  options: [
    {
      key: 'box',
      label: 'Box',
      type: 'select',
      default: 'inbox',
      choices: [
        { value: 'inbox', label: 'Inbox' },
        { value: 'sent', label: 'Sent' },
        { value: 'all', label: 'All' },
      ],
    },
    { key: 'unacknowledged', label: 'Only unacknowledged', type: 'boolean', default: false },
    { key: 'messageId', label: 'Message ID', type: 'text', default: '' },
  ],
  Component: MessagesWidget,
};

// Patients in Mission opens it to create a patient in missionId, or to edit
// patientId.
const Patient: Widget = {
  id: 'Patient',
  name: 'Patient',
  category: 'missions',
  description: 'Creates or edits one patient.',
  permission: 'patients.view',
  minWidth: 25,
  maxWidth: 100,
  minHeight: 10,
  maxHeight: 200,
  defaultWidth: 40,
  defaultHeight: 36,
  windowOnly: true,
  options: [
    { key: 'patientId', label: 'Patient ID', type: 'text', default: '' },
    { key: 'missionId', label: 'Mission ID', type: 'text', default: '' },
    // Creates a walk-in in this UHS instead (Patients in UHS).
    { key: 'uhsId', label: 'UHS ID', type: 'text', default: '' },
  ],
  title: (o) => (o.patientId === '' ? 'New patient' : 'Patient'),
  Component: PatientWidget,
};

// Patients in Mission opens it to link existing patients to missionId.
const LinkPatient: Widget = {
  id: 'LinkPatient',
  name: 'Link patient',
  category: 'missions',
  description: 'Finds patients by name and links them to one mission.',
  permission: 'patients.view',
  minWidth: 25,
  maxWidth: 100,
  minHeight: 10,
  maxHeight: 200,
  defaultWidth: 45,
  defaultHeight: 30,
  windowOnly: true,
  options: [{ key: 'missionId', label: 'Mission ID', type: 'text', default: '' }],
  Component: LinkPatientWidget,
};

// A patient row's menu opens it to move patientId into an UHS.
const AssignUhs: Widget = {
  id: 'AssignUhs',
  name: 'Assign to UHS',
  category: 'missions',
  description: 'Assigns one patient to an UHS of the scope, or removes it from its UHS.',
  permission: 'patients.view',
  minWidth: 25,
  maxWidth: 100,
  minHeight: 10,
  maxHeight: 200,
  defaultWidth: 35,
  defaultHeight: 30,
  windowOnly: true,
  options: [{ key: 'patientId', label: 'Patient ID', type: 'text', default: '' }],
  Component: AssignUhsWidget,
};

// A patient row's menu opens it to show patientId's missions and UHS stays.
const PatientHistory: Widget = {
  id: 'PatientHistory',
  name: 'Patient History',
  category: 'missions',
  description: "One patient's missions and UHS stays.",
  permission: 'patients.view',
  minWidth: 25,
  maxWidth: 120,
  minHeight: 10,
  maxHeight: 400,
  defaultWidth: 45,
  defaultHeight: 36,
  windowOnly: true,
  options: [{ key: 'patientId', label: 'Patient ID', type: 'text', default: '' }],
  Component: PatientHistoryWidget,
};

// The patients currently in one UHS (uhsId, switchable in the widget).
const UhsPatients: Widget = {
  id: 'UhsPatients',
  name: 'Patients in UHS',
  screen: true,
  category: 'missions',
  description: 'The patients currently in one UHS of the scope, by arrival.',
  permission: 'patients.view',
  minWidth: 20,
  maxWidth: 120,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 35,
  defaultHeight: 30,
  options: [{ key: 'uhsId', label: 'UHS ID', type: 'text', default: '' }],
  Component: UhsPatientsWidget,
};

// Counts only, from the API; the hours option is one of statisticsWindows.
const UhsStatistics: Widget = {
  id: 'UhsStatistics',
  name: 'UHS Statistics',
  screen: true,
  category: 'missions',
  description: "Occupancy, triage, medical categories and throughput of the scope's UHS.",
  permission: 'patients.view',
  minWidth: 25,
  maxWidth: 160,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 50,
  defaultHeight: 35,
  options: [
    {
      key: 'hours',
      label: 'Time window',
      type: 'select',
      default: '24',
      choices: statisticsWindows.map((w) => ({ value: String(w.value), label: w.label })),
    },
    { key: 'uhsId', label: 'UHS ID (empty: overview, all: totals)', type: 'text', default: '' },
  ],
  Component: UhsStatisticsWidget,
};

// Every patient across missions; the dashboard's selection stays.
const Patients: Widget = {
  id: 'Patients',
  name: 'Patients',
  screen: true,
  category: 'missions',
  description: 'Searches every patient by name and event and edits them with their missions.',
  permission: 'patients.view',
  minWidth: 25,
  maxWidth: 160,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 45,
  defaultHeight: 35,
  options: [
    { key: 'includeClosed', label: 'Include closed missions', type: 'boolean', default: false },
  ],
  Component: PatientsWidget,
};

// FMS 0, 5 and 9 leave a unit's status alone and wait here to be
// acknowledged.
const UnitRequests: Widget = {
  id: 'UnitRequests',
  name: 'Unit requests',
  category: 'general',
  permission: 'units.view',
  description: 'The units’ pending FMS 0, 5 and 9 requests, to acknowledge.',
  minWidth: 20,
  maxWidth: 160,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 40,
  defaultHeight: 30,
  options: [unitFunctionOption],
  Component: UnitRequestsWidget,
};

// A unit is on one mission at a time; units on another one are shown, but
// cannot be assigned until released there.
const AddUnit: Widget = {
  id: 'AddUnit',
  name: 'Add unit',
  category: 'missions',
  permission: 'missions.edit',
  description: 'Assigns units of the units server to the selected mission.',
  consumes: ['selection'],
  minWidth: 20,
  maxWidth: 120,
  minHeight: 10,
  maxHeight: 800,
  defaultWidth: 30,
  defaultHeight: 30,
  options: [unitFunctionOption],
  Component: AddUnitWidget,
};

// Every user may move a unit between scopes; the unit widgets show the units
// of the tab's scope.
const UnitScopes: Widget = {
  id: 'UnitScopes',
  name: 'Unit scopes',
  category: 'general',
  permission: 'units.view',
  description: 'Puts the units of the units server into mission scopes.',
  minWidth: 20,
  maxWidth: 160,
  minHeight: 8,
  maxHeight: 800,
  defaultWidth: 40,
  defaultHeight: 35,
  options: [unitFunctionOption],
  Component: UnitScopesWidget,
};

// The admin widgets open from the Admin menu only, so the picker leaves them
// out; a layout holding one shows a notice to whoever may not use it. Most
// need a personal permission (set per widget); access management stays with
// the admin group.
const adminWidget = {
  category: 'admin',
  adminOnly: true,
  hiddenInPicker: true,
  minWidth: 30,
  maxWidth: 120,
  minHeight: 15,
  maxHeight: 800,
  defaultWidth: 50,
  defaultHeight: 45,
} as const;

const MissionTypes: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'catalogs.manage',
  id: 'MissionTypes',
  name: 'Mission types',
  description: 'Manages the mission type groups and mission types, with CSV import and export.',
  defaultHeight: 55,
  Component: MissionTypesWidget,
};

const LogbookTypes: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'catalogs.manage',
  id: 'LogbookTypes',
  name: 'Logbook types',
  description: 'Manages the types of logbook entries.',
  Component: LogbookTypesWidget,
};

const FileTypes: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'catalogs.manage',
  id: 'FileTypes',
  name: 'File types',
  description: 'Manages the types of attached files.',
  Component: FileTypesWidget,
};

const MedicalCategories: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'catalogs.manage',
  id: 'MedicalCategories',
  name: 'Medical categories',
  description: 'Manages the medical categories of patients, each optionally below a parent.',
  Component: MedicalCategoriesWidget,
};

const TextBlocks: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'catalogs.manage',
  id: 'TextBlocks',
  name: 'Text blocks',
  description:
    'Manages the text blocks /block offers in the logbook entry, each optionally with a logbook type.',
  Component: TextBlocksWidget,
};

const Scopes: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'scopes.manage',
  id: 'Scopes',
  name: 'Scopes',
  description: 'Manages the mission scopes that users select to create missions in.',
  Component: ScopesWidget,
};

// userId highlights a user; Groups sets it.
const Users: Widget = {
  ...adminWidget,
  id: 'Users',
  name: 'Users',
  description: 'The users synced from LDAP, with their groups.',
  defaultWidth: 70,
  options: [{ key: 'userId', label: 'Highlighted user ID', type: 'text', default: '' }],
  Component: UsersWidget,
};

// groupId is the group shown first; Users sets it.
const Groups: Widget = {
  ...adminWidget,
  id: 'Groups',
  name: 'Groups',
  description: 'The LDAP groups and their members.',
  options: [{ key: 'groupId', label: 'Group ID', type: 'text', default: '' }],
  Component: GroupsWidget,
};

// groupId is the group shown first; Groups sets it.
const Permissions: Widget = {
  ...adminWidget,
  id: 'Permissions',
  name: 'Permissions',
  description: 'The personal permissions granted to each group and user.',
  defaultWidth: 60,
  options: [{ key: 'groupId', label: 'Group ID', type: 'text', default: '' }],
  Component: PermissionsWidget,
};

// The user functions users choose at sign-in, with their functional
// permissions and groups.
const Uhs: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'uhs.manage',
  id: 'Uhs',
  name: 'UHS',
  description: 'Manages the UHS (Unfallhilfsstellen) of every scope and their user functions.',
  defaultWidth: 60,
  defaultHeight: 50,
  Component: UhsWidget,
};

const UserFunctions: Widget = {
  ...adminWidget,
  id: 'UserFunctions',
  name: 'User functions',
  description: 'The user functions users work as, their permissions and who may choose them.',
  defaultWidth: 80,
  defaultHeight: 60,
  // The function it opens on (from the UHS widget).
  options: [{ key: 'functionId', label: 'Function ID', type: 'text', default: '' }],
  Component: UserFunctionsWidget,
};

// Every user's active sessions.
const Sessions: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'sessions.view',
  id: 'Sessions',
  name: 'Sessions',
  description: 'Who works as which function in which scope, with End to end a session.',
  defaultWidth: 80,
  Component: SessionsWidget,
};

// Links the displays at /screen to the session's scope and sends them what to
// show.
const Screens: Widget = {
  ...adminWidget,
  category: 'general',
  adminOnly: false,
  permission: 'screens.control',
  id: 'Screens',
  name: 'Screens',
  description:
    'The displays showing /screen: link one to this scope for a time and send it a layout, a mission or a map view.',
  defaultWidth: 80,
  Component: ScreensWidget,
};

const Tokens: Widget = {
  ...adminWidget,
  category: 'general',
  adminOnly: false,
  id: 'Tokens',
  name: 'Tokens',
  description: 'Your static API and MCP tokens: issue and revoke them.',
  defaultWidth: 80,
  Component: TokensWidget,
};

// The AAO's catalogs: unit types, a rule per mission type and the global
// settings with the global substitutions.
const UnitTypes: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'aao.manage',
  id: 'UnitTypes',
  name: 'Unit types',
  description: 'Manages the unit types of the AAO, each named after a function code.',
  defaultWidth: 60,
  Component: UnitTypesWidget,
};

const AaoRules: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'aao.manage',
  id: 'AaoRules',
  name: 'AAO rules',
  description: 'Manages the AAO rule of each mission type and its substitutions.',
  defaultWidth: 60,
  defaultHeight: 60,
  options: [{ key: 'missionTypeId', label: 'Mission type ID', type: 'text', default: '' }],
  Component: AaoRulesWidget,
};

const AaoSettings: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'aao.manage',
  id: 'AaoSettings',
  name: 'AAO settings',
  description: 'The FMS statuses a proposed unit may have, and the global substitutions.',
  defaultWidth: 50,
  defaultHeight: 55,
  Component: AaoSettingsWidget,
};

const MapStyles: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'maps.manage',
  id: 'MapStyles',
  name: 'Map styles',
  description: 'Manages the map styles the Map widget can show.',
  defaultWidth: 70,
  Component: MapStylesWidget,
};

const WmtsLayers: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'maps.manage',
  id: 'WmtsLayers',
  name: 'WMTS layers',
  description: 'Manages the layers of public WMTS servers that every map offers as overlays.',
  defaultWidth: 70,
  Component: WmtsLayersWidget,
};

// What every map starts with: the default style and the overlays switched on.
const MapAdmin: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'maps.manage',
  id: 'MapAdmin',
  name: 'Map admin',
  description: 'Sets the default map style and which overlays every map starts with.',
  defaultWidth: 60,
  Component: MapAdminWidget,
};

// The overlays the session scope's maps start with, in place of Map Defaults'.
const ScopeMapDefaults: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'maps.scope_overlays',
  id: 'ScopeMapDefaults',
  name: 'Scope map defaults',
  description: "Sets which overlays the maps of the session's scope start with, and where.",
  defaultWidth: 60,
  Component: ScopeMapDefaultsWidget,
};

// Where the browsers find address-serv and the tile server (admin group).
const ServiceUrls: Widget = {
  ...adminWidget,
  id: 'ServiceUrls',
  name: 'Service URLs',
  description: 'Sets the URLs of the address directory and the tile server.',
  Component: ServiceUrlsWidget,
};

// The cloud and its local caches, which every browser may connect to (admin
// group).
const Instances: Widget = {
  ...adminWidget,
  id: 'Instances',
  name: 'Instances',
  description: 'Lists the cloud and the read-only local caches the app can connect to.',
  Component: InstancesWidget,
};

// The fields a new mission must have (admin group).
const MissionSettings: Widget = {
  ...adminWidget,
  id: 'MissionSettings',
  name: 'Mission settings',
  description: 'Sets which fields must be filled in when a mission is created.',
  Component: MissionSettingsWidget,
};

// The priority labels and the Default scope's chat flag.
const MessageSettings: Widget = {
  ...adminWidget,
  id: 'MessageSettings',
  name: 'Message settings',
  description: 'Sets the labels of the message priorities and turns the chat on in Default.',
  Component: MessageSettingsWidget,
};

// How messages were transmitted besides the chat (Tetra, Email, Melder).
const TransmissionWays: Widget = {
  ...adminWidget,
  id: 'TransmissionWays',
  name: 'Transmission ways',
  description: 'Manages the ways a message can be marked as transmitted, such as Tetra or Email.',
  Component: TransmissionWaysWidget,
};

// Global tags (admins) and the scope's tags (messages.view).
const MessageTags: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'messages.view',
  id: 'MessageTags',
  name: 'Message tags',
  description: 'Manages the tags messages can be given, global ones and the scope’s.',
  Component: MessageTagsWidget,
};

// Every user's dashboard layouts: rename, share with everyone or make
// personal, export, delete.
const Layouts: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'layouts.manage',
  id: 'Layouts',
  name: 'Layouts',
  description: 'Manages every user’s dashboard layouts and which are shared with everyone.',
  defaultWidth: 80,
  Component: LayoutsWidget,
};

// The rules the API runs on its own: a trigger, filters and actions, edited
// as a graph.
const Workflows: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'workflows.view',
  id: 'Workflows',
  name: 'Workflows',
  description: 'Manages the workflows the API runs when missions and tasks change.',
  maxWidth: 200,
  defaultWidth: 110,
  defaultHeight: 70,
  Component: WorkflowsWidget,
};

const ExportTemplates: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'export-templates.manage',
  id: 'ExportTemplates',
  name: 'Export templates',
  description: 'The templates missions are printed and reports made with.',
  minWidth: 40,
  maxWidth: 160,
  minHeight: 20,
  defaultWidth: 80,
  defaultHeight: 60,
  Component: ExportTemplatesWidget,
};

// The admins' configuration as one JSON file, matched by name on import.
// The go-backup-tool instances of the menu bar's backup status.
const BackupInstances: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'backups.view',
  id: 'BackupInstances',
  name: 'Backup servers',
  description: 'Manages the backup servers whose jobs the menu bar shows.',
  defaultWidth: 80,
  Component: BackupInstancesWidget,
};

const ConfigTransfer: Widget = {
  ...adminWidget,
  id: 'ConfigTransfer',
  name: 'Import / export configuration',
  description:
    'Exports the catalogs, map styles and defaults, export templates, workflows and group permissions as JSON, and imports such a file.',
  defaultWidth: 60,
  defaultHeight: 60,
  Component: ConfigTransferWidget,
};

// The options are the filter it starts with; the other admin widgets set them.
const AuditLog: Widget = {
  ...adminWidget,
  adminOnly: false,
  permission: 'audit.view',
  id: 'AuditLog',
  name: 'Audit log',
  description: 'Every recorded change, newest first, filterable by entity and actor.',
  defaultWidth: 60,
  defaultHeight: 50,
  options: [
    { key: 'entityType', label: 'Entity type', type: 'text', default: '' },
    { key: 'entityId', label: 'Entity ID', type: 'text', default: '' },
    { key: 'actor', label: 'Actor', type: 'text', default: '' },
  ],
  title: (o) => {
    if (o.actor !== '') return `Audit log: changes by ${String(o.actor)}`;
    if (o.entityType !== '') return `Audit log: ${String(o.entityType)}`;
    return 'Audit log';
  },
  Component: AuditLogWidget,
};

export const widgets: Record<string, Widget> = Object.fromEntries(
  [
    MissionsList,
    MissionArchive,
    MissionDetails,
    MapView,
    ActiveMissions,
    Logbook,
    LogbookForm,
    FileList,
    AttachmentViewer,
    Reports,
    CreateReport,
    PdfViewer,
    MissionTypes,
    LogbookTypes,
    FileTypes,
    MedicalCategories,
    TextBlocks,
    Scopes,
    Uhs,
    UnitTypes,
    AaoRules,
    AaoSettings,
    AssignUhs,
    PatientHistory,
    UhsPatients,
    UhsStatistics,
    MapStyles,
    WmtsLayers,
    MapAdmin,
    ScopeMapDefaults,
    MissionSettings,
    MessageSettings,
    ServiceUrls,
    Instances,
    MessageTags,
    TransmissionWays,
    ExportTemplates,
    Workflows,
    BackupInstances,
    Layouts,
    ConfigTransfer,
    Users,
    Groups,
    Permissions,
    UserFunctions,
    Sessions,
    Screens,
    Tokens,
    AuditLog,
    BackupStatus,
    Storage,
    UnitStatus,
    UnitRequests,
    UnitScopes,
    MissionUnits,
    ProposedUnits,
    Tasks,
    AddUnit,
    MissionPatients,
    Patient,
    LinkPatient,
    Patients,
    Messages,
    Example,
  ].map((w) => [w.id, w]),
);
