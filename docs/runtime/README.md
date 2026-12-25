# Admin widgets

Everything the app can be configured with while it runs is stored by the API, and set in widgets of the **Admin** category. Open them from the menu bar's **Admin** menu, which groups them like the sections below, or add them to a layout. A widget is listed only for users who hold its permission. Those marked _admin group_ are for members of the API's `ADMIN_GROUP`.

What each setting does in the API, and the permissions themselves, are in the [API's runtime configuration](https://nils-witt.github.io/TMD-API/#/runtime/).

## Access

| Widget         | Permission      | What                                                                                                                                     |
| -------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| User functions | admin group     | The user functions users work as, their permissions, who may choose them, their views (desktop, responsive) and the `/m` pages they show |
| Permissions    | admin group     | The personal permissions granted to each group and user                                                                                  |
| Users          | admin group     | The users synced from LDAP, with their groups                                                                                            |
| Groups         | admin group     | The LDAP groups and their members                                                                                                        |
| Sessions       | `sessions.view` | Who works as which function in which scope, with End to end a session                                                                    |
| Scopes         | `scopes.manage` | The mission scopes users select to create missions in, as a tree: a sub scope (Parent) takes its parent's type, up to 5 levels deep      |
| UHS            | `uhs.manage`    | The UHS (Unfallhilfsstellen) of every scope and their user functions                                                                     |

## Catalogs

| Widget             | Permission        | What                                                                                    |
| ------------------ | ----------------- | --------------------------------------------------------------------------------------- |
| Mission types      | `catalogs.manage` | Mission type groups and mission types, with CSV import and export                       |
| Logbook types      | `catalogs.manage` | The types of logbook entries                                                            |
| File types         | `catalogs.manage` | The types of attached files                                                             |
| Medical categories | `catalogs.manage` | The medical categories of patients, each optionally below a parent                      |
| Text blocks        | `catalogs.manage` | The text blocks `/block` offers in a logbook entry, each optionally with a logbook type |

## AAO

| Widget       | Permission   | What                                                                    |
| ------------ | ------------ | ----------------------------------------------------------------------- |
| Unit types   | `aao.manage` | The unit types of the AAO, each named after a function code             |
| AAO rules    | `aao.manage` | The AAO rule of each mission type and its substitutions                 |
| AAO settings | `aao.manage` | The FMS statuses a proposed unit may have, and the global substitutions |

## Messages

| Widget            | Permission      | What                                                                                                             |
| ----------------- | --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Message settings  | admin group     | The labels of the message priorities I–IV, and the chat in the Default scope (other scopes turn it on in Scopes) |
| Transmission ways | admin group     | The ways a message can be marked as transmitted, such as Tetra or Email                                          |
| Message tags      | `messages.view` | The tags messages can be given: global ones (admins) and the scope's                                             |

## Maps

| Widget             | Permission                         | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Map styles         | `maps.manage`                      | The background maps the Map widget can show: vector styles or raster tiles, see [below](#background-maps)                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| WMTS layers        | `maps.manage`                      | Layers of public WMTS servers that every map offers as overlays, see [below](#wmts-layers)                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Map admin          | `maps.manage`                      | The default map style, the overlays every map starts with and the overlays every client is asked to download for offline use                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Scope map defaults | `maps.scope_overlays` (functional) | The overlays the maps of the session's mission scope start with, in place of Map admin's, and the view they start at (latitude, longitude, zoom); its sub scopes without their own inherit each. Inherit goes back to the parent scope's (for overlays, else Map admin's; for the view, else each map's own). A Map widget whose layout sets its own start view, and a map moved on `/m`, keep theirs. The Map widget's action bar also offers Set as Scope Start View, which saves where the map is (after a confirmation). Missions → Scope Map Defaults |

### Background maps

A map style is a name and an https URL, which is one of:

- the URL of a [MapLibre style](https://maplibre.org/maplibre-style-spec/) JSON;
- a raster map's tile URL with placeholders, in Web Mercator: `https://tiles.example.com/{z}/{x}/{y}.png` (XYZ or WMTS), `{quadkey}`, or `{bbox-epsg-3857}` in a WMS GetMap URL with a 256 × 256 pixel PNG or JPEG image. Beyond zoom 19 the map enlarges the tiles of zoom 19.

The browser loads either without the user's token, so the server must be public to the users and allow the app's origin (CORS). `{s}` subdomains and TMS tiles (`{-y}`) are not supported. Check the provider's terms of use: the map shows no attribution.

### WMTS layers

Every map offers these layers as overlays, beside the tile server's. To add one (Admin → WMTS Layers), enter the address of the WMTS server or of its capabilities document, choose **Load layers**, pick a layer and adjust its name, description and attribution, which the map shows while the layer is on. The API stores the layer with its tile URL, so maps don't read the capabilities again. After a change at the server (another address, zoom levels or date), edit the layer and load it anew.

The server must be reachable for every user over https without signing in, and allow the app's origin (CORS), for the capabilities and the tiles. Every user can see the URL, a key in it included.

A map can show layers that

- are offered in Web Mercator (EPSG:3857), in the usual tile grid of web maps with 256 or 512 pixel tiles;
- name their zoom levels by their number, plain or in two digits, also after a prefix (`7`, `07`, `EPSG:3857:7`);
- have PNG, WebP or JPEG tiles.

The others are listed with the reason. The default style is used, and the default value of each dimension, such as the time.

WMTS layers can be on by default (Map admin, Scope map defaults) and are sent to screens with a map view. They cannot be downloaded for offline use; tiles already shown are kept for a day.

## Service URLs

The **Service URLs** widget (admin group) sets the URLs of address-serv and the tile server, and their mTLS variants. Once signed in, they win over the fallbacks in [`config.json`](../configuration/environment.md). An empty client certificate URL is `config.json`'s if the plain URL is the same as there, else the plain one. The API's URL itself comes from `config.json` only.

## Instances

The **Instances** widget (admin group) lists the cloud and its read-only local caches, each with the URLs of its API, address-serv and tile server (and their mTLS variants), and of its units server, which only the other instances call. Every browser keeps the list and may connect to the enabled entries, so it finds a cache when the cloud can't be reached ([Local caches](../user/responsive.md#local-caches)). An empty address or tile URL means that this instance has none; an empty client certificate URL is the plain one. For the instance `config.json` names, `config.json`'s API URLs win; the list's client certificate URL of the API is used when `config.json` has none, but only in browsers that already loaded the list after a sign-in. Set `MTLS_API_BASE_URL` so that the first sign-in can use a certificate too.

To let a cache get the data, enter the **server ID** and **public key** its API logs at startup. The list decides where browsers send sign-ins and which servers receive the data, so only add servers you run. How to set up a cache is in the [API's docs](https://github.com/Nils-witt/TMD-API/blob/main/docs/operations/caches.md).

List the cloud too, with the API URL of `config.json`: it gives the cloud its name, and an app served from a vehicle finds it.

## Missions and reports

| Widget           | Permission                | What                                                                                                    |
| ---------------- | ------------------------- | ------------------------------------------------------------------------------------------------------- |
| Mission settings | admin group               | The fields that must be filled in when a mission is created, besides the occurred event, in every scope |
| Workflows        | `workflows.view`          | The workflows the API runs when missions and tasks change                                               |
| Export templates | `export-templates.manage` | The templates missions are printed and reports made with                                                |

## Operations

| Widget                        | Permission       | What                                                                                                                                           |
| ----------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Layouts                       | `layouts.manage` | Every user's dashboard layouts, and which are shared ([Layouts](layouts.md))                                                                   |
| Backup servers                | `backups.view`   | The backup servers whose jobs the menu bar shows                                                                                               |
| Import / export configuration | admin group      | Exports the catalogs, map styles, WMTS layers and defaults, export templates, workflows and group permissions as JSON, and imports such a file |
| Audit log                     | `audit.view`     | Every recorded change, newest first, filterable by entity and actor                                                                            |
