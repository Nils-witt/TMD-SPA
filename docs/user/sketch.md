# Map sketch

Each mission scope has one sketch: shapes, tactical signs and groups drawn over the Map widget. Everyone in the scope sees the same sketch, and changes show up live. The sketch is always drawn above the map overlays, and the mission pins and units above the sketch. Reading it needs `sketches.view`, drawing `sketches.edit` (which includes view).

The buttons at the map's top left switch the mode:

- **View** shows the sketch.
- **Edit** (pencil) opens the drawing tools. It needs `sketches.edit` and a connection; offline the sketch is read-only.
- **Timeline** (clock) shows the sketch as it was at an earlier time, picked on the time ruler at the bottom of the map: the time under the line in the middle is the one shown. Drag or scroll the ruler, or click a time on it; it reaches from the sketch's first saved state to now. Dots mark the saved states, and the line snaps to one close by; the arrows jump to the previous or next state. Zoom with the magnifiers, <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + scroll, a pinch, or <kbd>+</kbd> / <kbd>−</kbd> on the focused ruler (whose arrow keys move by the ticks, Page Up / Page Down by an hour, Home to the first state, End to now). **Live** returns to the current sketch. Earlier states are read-only. At an earlier time the map shows the newest state saved by then and puts the units where they were at that time (their newest position by then, from the units server's position history), without their status; units with no position by then are not shown.

On `/m` the map has View and Timeline only.

## Drawing

The tools on the left draw a point, line, polygon, rectangle, circle, freehand line or **tactical sign**. After drawing, name the shape; Cancel removes it. A sign opens the sign editor with a live preview, which offers only the parts its base shape shows and starts from the last sign you made.

Pick a colour from the presets or the custom picker. The palette button edits the presets (1 to 16 colours, kept in this browser) and resets them. **Fill areas** fills polygons, rectangles and circles, and **Opacity** sets how opaque the fill is drawn (everyone sees the same).

With the **Select** tool, click a shape to move it, drag its points or resize it. The selected shape shows on the left with its length, area or position: Rename (Edit for a sign), Delete (or the Delete key), and a click on a colour or Fill changes it; for a selected area the Opacity slider starts from its own, and letting go of it changes it. Escape deselects.

**Clear all** deletes every shape and group after asking.

## Change groups

**Start change group** collects the following changes without saving them, so others see them only together. The bar at the bottom counts them: **Commit** saves them with an optional description, **Discard** throws them away after asking. An open change group survives a reload in this browser. The timeline lists a committed change group as one state, with its description.

If someone else changed a shape in the meantime, your change is refused and the map shows their version.

## The shapes panel

The panel at the top right lists the shapes **In view** (each with its colour, a sign with its symbol) with their length, area or position, and the **Groups** tree. In Edit mode you can create, rename and delete groups (a deleted group's content moves up) and move shapes and groups by dragging them onto a group, or onto the list to take them out of their group. A click on a shape selects it and zooms the map to it, beside the panel; a click on a group's name zooms to all its shapes.

The sketches of the scope's sub scopes are listed in **Groups** too, each as a folder named after its sub scope (nested as the scopes are; only those with something drawn). They are read-only: you draw only in your session's scope. Their folders start hidden; the eye button shows one, and the choice is kept like any other. Their shapes are listed **In view** only while their folder is shown.

The eye button hides a shape or group, only for you and per scope; the mode bar's **hidden** button shows them all again, but leaves the sub scopes' folders as they are. The arrow collapses the panel. Drag the panel's bottom-left corner to resize it (or focus it and use the arrow keys); double-click the corner to go back to the default size. The size is kept in this browser.

The **History** on the left lists the latest changes with who made them.
