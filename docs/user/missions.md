# Missions

## Finding a mission

- **Missions** lists the active missions by status; pick one to work on it. Its options sort them by creation (newest first, the default), by last change (latest first) or by mission type (A–Z, those without a type last), also within each status when grouped, and choose which statuses start collapsed or are hidden. The last change is that of the mission itself.
- **Mission archive** searches all missions by their fields and lists the matches in a table.
- **Map** shows missions and units; click a mission, or a unit on one, to select it. A click on a unit also shows the area it may be in when its position is inaccurate (see [Units](units.md#position-accuracy-on-the-map)).
- **Active missions** counts the missions that were active within recent time frames.

A closed mission is read-only in every widget.

## Mission details

**Mission** shows and edits the selected mission, or creates a new one in your session's scope. Missions of its sub scopes are listed too. Address fields suggest addresses from address-serv, where it is configured.

Fields marked * must be filled in to create a mission: the occurred event, and those your admins require (Mission settings). The map's **Create New Mission Here** asks for the occurred event only; when another required field is missing, create the mission in **Mission** instead. Existing missions can be changed without the required fields.

## Logbook and files

- **Logbook** is the selected mission's logbook. Entries can't be changed; attachments can only be revoked.
- **New logbook entry** writes an entry, with a logbook type and files. Type `/block` to insert a text block.
- **Files** lists the files attached to the logbook, and **Attachment** shows one: PDFs and images in the viewer, with text recognition (OCR) for scans.

## Tasks

**Tasks** lists the selected mission's tasks: create, edit, mark done and archive them. Workflows can create **action tasks**; execute their action once from here, and a success is final.

## Reports

- **Create report** makes a report of a done or closed mission from an export template.
- **Reports** lists the mission reports: share them, download them, and upload the signed PDF.
- **Document** shows one PDF, an intermediate report or a report.

The templates and the rules behind them are in the [API's Reports page](https://nils-witt.github.io/TMD-API/#/user/reports).
