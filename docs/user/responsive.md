# Responsive view, offline and PWA

## Responsive view

Under `/m` the app has a view for phones and tablets, independent of the dashboard. Its pages: missions, mission, new mission, map, archive, reports, messages, settings, and the UHS view for UHS functions. Your user function decides which pages it shows.

Small touch screens opening `/` are sent to `/m`. To use the desktop on such a device, choose the desktop view in the responsive Settings; TMD-SPA → Responsive View on the desktop switches back. Your function may allow only one of the two views.

Settings also holds the theme.

## Offline mode

When the API can't be reached, the app goes read-only and keeps showing the last data: the missions, their logbooks and files are kept on the device. Writes are refused until it is back online. Patients, messages and AAO proposals are online only.

## Install as an app

The app is a progressive web app: install it from the browser (Add to Home Screen on iOS). A service worker keeps the app's files, so it starts without a network. When a new version is found, a notice offers to reload.
