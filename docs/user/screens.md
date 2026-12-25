# Screens

A screen is a display that shows Universam without anyone signed in, for example on the wall of a control room. It opens `/screen`, and an operator controls it from their own desktop view. People in front of it can scroll and move the map, nothing else.

## Setting up a display

1. Open `https://<host>/screen` in the display's browser, best in kiosk or full-screen mode. It shows a short name, for example `KDP-772`.
2. On your desktop, open Screens → Manage Screens. The list has every screen that waits for a link and those linked to your scope.
3. Compare the name with the display and choose **Link…**.

The menu and the widget need the permission `screens.control`, which admins grant to user functions. They are not part of the responsive view.

A name on the list only says that some browser opened `/screen`: always check that it is the one you see on the display.

## Links

A link ties the screen to the scope of your session until the time you enter, at most 30 days unless your administrator set another limit. **Change…** sets another end or switches, **Unlink…** ends the link at once.

A linked screen sees the missions, logbook, units and sketch of that scope and its sub scopes. Two switches add more:

- **Show patients**: only for operators who may see patients themselves, and not at a local cache.
- **Show all messages**: only for operators who may see all messages.

When the link ends, the screen deletes the data it kept, shows its name and waits for the next one.

## Sending

A screen follows nothing by itself. Send it what it should show, from the widget to one screen or from the Screens menu to several:

- **Layout**: the layout of this window (of a layout with several monitors: this window's monitor), as it is now. Send it again after changing it. Widgets for entering or administering something show a notice on a screen.
- **Mission**: the mission selected here, and the unit selected on the map. The screen's map moves there. With none selected, the screen shows none.
- **Map view**: position, zoom and the visible overlays of a map open in this window. With several open, choose one.

Every map of a screen shows the last map view sent, with its overlays: only those, and only as long as you may see them yourself. Before a map view is sent, a map shows the base map without overlays, whatever the layout or the scope say. Send the mission or the map view again to bring a map back that somebody moved.

Patients in UHS shows the UHS set as an option of the widget in the layout.

Linking, changes, unlinking and everything sent are in the audit log; at a local cache only in the server's log.

## Without a connection

The screen shows a notice with the time of its last data and goes on showing it until the link ends. Patients, messages and data older than 24 hours are not shown then.

## Good to know

- All windows of one browser are the same screen. Use one browser profile per display.
- A screen does not disturb someone signed in in another tab of the same browser, and keeps its data apart from theirs.
- New versions are loaded without asking. If somebody is signed in in another tab, the screen waits until they are gone.
- Screens exist at one instance: at the cloud or at a [local cache](responsive.md#local-caches). A screen never switches by itself. If the browser knows other instances, the waiting page lets you choose one; link it there again.
