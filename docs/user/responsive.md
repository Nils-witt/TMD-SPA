# Responsive view, offline and PWA

## Responsive view

Under `/m` the app has a view for phones and tablets, independent of the dashboard. Its pages: missions, mission, new mission, map, archive, reports, messages, settings, and the UHS view for UHS functions. Your user function decides which pages it shows.

Small touch screens opening `/` are sent to `/m`. To use the desktop on such a device, choose the desktop view in the responsive Settings; TMD-SPA → Responsive View on the desktop switches back. Your function may allow only one of the two views.

Settings also holds the theme.

## Offline mode

When the API can't be reached, the app goes read-only and keeps showing the last data: the missions, their logbooks and files are kept on the device. Writes are refused until it is back online. Patients, messages and AAO proposals are online only.

### Local caches

Where your organization runs local caches, for example in vehicles, the app connects to one while the cloud can't be reached. A cache holds a read-only copy of the data and keeps up with the cloud whenever it has a connection.

- **Automatic** (the default): after about 10 seconds without the cloud, the app switches to the cache it reaches with the newest data, and returns once the cloud has answered for a minute. You keep your user function and scope. While a form holds input that isn't saved, the app stays where it is and offers **Switch Now** instead.
- **Your choice:** pick an instance on the login page, in the menu bar (beside your user function) or in `/m`'s Settings → Connection. The app then stays there, also when it can't be reached, until you choose Automatic again. The choice holds for this browser.

At a cache nothing can be changed. A banner names it and says how old its data is. Missions, logbooks, files, reports and messages can be read; patients, UHS statistics, workflows and the backup status exist only at the cloud. Units show what the cache knows.

The list of instances is loaded while you are signed in, so sign in at the cloud once on every device you take along. The app then also keeps an **offline pass**, which lets you read at the caches for 24 hours without the identity provider; it is renewed while the cloud can be reached. The pass is stored in the browser until you log out: log out on shared devices. With a client certificate no pass is needed. If the app returns to the cloud without a sign-in to use there, the banner offers **Log In**.

The browser may ask whether the app may access devices on your local network: allow it, or the caches can't be reached.

### Maps offline

The map keeps what it has shown: the base map's tiles for a day, and the tiles of a tile server overlay for as long as the overlay stays at its version. To have a whole overlay offline, including the parts you never looked at, download it: the download button beside the overlay in the map's Options (desktop) or in Settings → Map overlays (`/m`). WMTS layers cannot be downloaded; like the base map, their tiles are kept for a day. While a download runs it shows the progress; afterwards a check mark, or a warning when some tiles are missing, in which case the button fetches only the missing ones. The download goes on when you close the dialog, as long as the page stays open.

Which overlays a map starts with is set by your administrator, and may differ per mission scope: a user function with `maps.scope_overlays` sets them for its scope (Missions → Scope Map Defaults), and its sub scopes take them unless they have their own. Overlays you switched on or off yourself stay so. The same function may set where the maps of its scope start; on `/m` the map opens there until you move it, and then where you left it in that scope.

Your administrator may propose overlays to keep offline. After you sign in and choose your function, a dialog then lists those this browser has not downloaded whole: Download fetches them (the dialog shows the progress, and the download goes on after Close), Later asks again in your next session. A new version of a proposed overlay, or a newly proposed one, is asked about again.

When the tile server publishes a new version of an overlay, the map shows the new one and the stored tiles of the old one are deleted, so download it again. Overlays you no longer see, and all overlays when you log out, are deleted from the device; the base maps stay.

### Storage

The Storage section below the overlays (Map Options on the desktop, Settings on `/m`), and on the desktop the Storage widget (TMD-SPA → Storage, which also lists what uses the space: the app's files, each downloaded overlay version, each basemap server's tiles and the offline mission data, attachments and reports; each can be deleted, and the app loads it again when needed. Deleting the app files means the app starts only with a connection until its next update),

**Reset app** (Reset App… in the Storage widget, Reset app under Session in `/m`'s Settings) deletes everything the app keeps in the browser: its service worker, caches, offline data and the settings stored on the device. You are signed out and the app starts as on its first visit; nothing on the server changes. Use it when the app misbehaves on a device or before handing the device on. shows how much of the browser's storage the app uses, offline data and maps included, and how much is available. By default the browser may delete it all when space runs low ("Best effort"). **Make persistent** asks the browser to keep it: Chrome and Edge decide on their own (an installed app is usually granted), Firefox asks you, Safari keeps the data of an app added to the home screen. A persistent app's data is deleted only by you or by logging out.

## Install as an app

The app is a progressive web app: install it from the browser (Add to Home Screen on iOS). A service worker keeps the app's files, so it starts without a network. When a new version is found, a notice offers to reload.
