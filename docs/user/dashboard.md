# The dashboard

The desktop view is a dashboard of widget windows under a menu bar.

## Widgets

Open a widget from the menu bar or the widget picker, which lists them by category: Missions, Logbook, Files, Map, General and Admin. Windows can be moved and resized. Many widgets work on the **selected mission**: pick one in Missions, Mission archive or the Map, and the others follow.

| Category | Widgets                                                                                                                                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missions | Missions, Mission archive, Mission, Active missions, Tasks, Units in mission, Proposed units, Add unit, Patients in mission, Patient, Link patient, Assign to UHS, Patients, Patients in UHS, Patient history, UHS statistics |
| Logbook  | Logbook, New logbook entry                                                                                                                                                                                                    |
| Files    | Files, Attachment, Reports, Create report, Document                                                                                                                                                                           |
| Map      | Map                                                                                                                                                                                                                           |
| General  | Messages, Unit status, Unit requests, Unit scopes, Backup status, Storage, Tokens, Screens                                                                                                                                    |
| Admin    | See [Admin widgets](../runtime/README.md)                                                                                                                                                                                     |

Some widgets have options (in the widget's menu), such as the time frames of Active missions or the start position of the Map. When your administrator has set up several map styles, **Options** in the Map's action bar switches the background map; each Map widget on the dashboard keeps its own choice until the browser tab is closed, and Default goes back to the layout's. Options also switches the overlays on and off and sets their opacity: the tile server's, and the WMTS layers your administrator added. With the permission to set the scope's map defaults, the Map's action bar has Set as Scope Start View: the maps of the session's scope then start where this one is. The Map also shows the scope's sketch; see [Map sketch](sketch.md).

## Layouts

The View menu switches between the layouts you can see, and holds their actions: edit, save, use as your default, and (for admins) share. In edit mode you add, arrange and remove widgets, with undo and redo, and you can export and import a layout as a file. How layouts are shared is in [Layouts](../runtime/layouts.md).

## Several windows and monitors

A layout can span several browser windows, one per monitor. Windows joined to the same **channel** share the selected mission, so selecting it on one monitor updates the widgets on the others. The menu bar shows the channel. Unsaved edits of a mission in another window of the channel are shown too, so you don't overwrite them.

## Menu bar indicators

- **Live**: whether the app receives live updates from the API.
- **Connections**: green when every connected service (units server, tile server, address-serv) is reachable, warning-colored when some and red when none are.
- **Unit requests**: pending FMS requests to acknowledge.
- **Messages**: unread messages.
- **Backup**: the state of the backup jobs, for users who may see it.
