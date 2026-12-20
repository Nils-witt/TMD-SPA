# Signing in

## Sign-in

The login page offers two ways in:

- **Authentik.** You sign in at the identity provider and return to the app. The app renews your sign-in in the background while it is open.
- **Client certificate.** Only where an mTLS proxy is set up. The browser may ask which certificate to use. The choice is kept for the tab, so a reload signs you in again; Log Out forgets it.

Any refused request (401) shows the login page again.

## Session: user function and scope

After signing in you pick a **user function** (the role you work as, such as a dispatcher or an UHS) and a **mission scope**. Your last choice is preselected. The function decides your functional permissions, which apply only in the chosen scope. A user without any function can't sign in.

- **Sub scopes.** Scopes can nest up to 5 levels deep; the picker lists them as a tree. A session sees the missions, patients, UHS and units of its scope and of every scope below it, and can create missions in any of them. The chat stays the session scope's own, and so does the sketch, though the Map lists the sub scopes' sketches read-only (see [Sketch](sketch.md)). Default is no scope's parent.

- **Switching.** Change the function or scope from the menu bar's session menu, or the header on `/m`. The session is per browser: switching or ending it in one tab reloads the others.
- **UHS functions.** A function that belongs to an UHS fixes the scope to its UHS's, sees only the patients currently in it, and opens the UHS view.
- **Views.** A function allows the desktop view, the [responsive view](responsive.md) or both. The app sends you to the one your function allows.
- **Ended sessions.** When an admin ends your session, or it ends for another reason, the app asks you to pick a function again and says why.

Log Out ends the session and signs you out at the provider.

## Permissions

Widgets and menu items you lack the permission for are not offered, or disabled with a hint. Your permissions are the personal ones (from your groups and yourself) and the functional ones of your session's function. Admins manage them in the [admin widgets](../runtime/README.md#access).

## About

TMD-SPA → About shows your user and groups, and the versions of the app, the API and each connected service.
