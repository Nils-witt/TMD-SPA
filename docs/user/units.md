# Units and the AAO

Units, their FMS statuses and positions come from the units server, through the API.

| Widget           | What                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| Unit status      | The latest FMS status changes, live                                                                 |
| Unit requests    | The units' pending FMS 0, 5 and 9 requests, to acknowledge; the menu bar shows how many are waiting |
| Unit scopes      | Puts the units into mission scopes                                                                  |
| Units in mission | The units assigned to the selected mission, with their live FMS status                              |
| Add unit         | Assigns units to the selected mission                                                               |
| Map              | Units at their positions                                                                            |

## Logging an entry for a unit

Right-click a unit (or press the context-menu key on it) in Unit status, Unit requests, Units in mission, Add unit, Proposed units or on the Map and choose **Log Entry…**: a New logbook entry window opens with the unit as sender. The entry goes to the mission of the widget (Units in mission, Proposed units), else to the mission the unit is on, which is selected first, else to the selected mission; with none of them the item is disabled.

## Units in mission

Right-click a unit (or press the context-menu key on it) for its menu. Besides **Log Entry…**, a current unit offers:

- **Send Alarm…** alarms the unit to the mission again, after you confirm, with the same alarm the AAO sends: the mission type, address and position (`units.alarm`). It is not offered offline or on a closed mission, and a mission without a position cannot be alarmed.
- **Send Update…** tells the unit that the mission changed. Tick what changed (type, address, position or details); the unit gets the mission as it is now. Nothing is sent by itself when you edit a mission.
- **Send Abort…** tells the unit that the mission is aborted for it, with an optional reason. The unit stays assigned until you release it. Both need `units.alarm` and, like the alarm, are not offered offline or on a closed mission; the mission needs no position.
- **Release** releases the unit from the mission (`missions.edit`).

## Position accuracy on the map

The units server reports how accurate each position is, as a radius. On the Map, a unit whose position is less accurate than the threshold gets an orange **!** badge and a dashed outline, and one whose accuracy is unknown a grey **?**; the tooltip gives the accuracy. Click a unit to focus it: if its position is inaccurate, the map draws the area it may be in as an orange circle. Clicking the unit again, the map beside it, or pressing Escape clears it. A unit on a mission also selects that mission. The threshold, 100 m unless set, is the Map's **Position accuracy threshold (m)** option.

## AAO proposals

The AAO (Alarm- und Ausrückeordnung) proposes units for a mission from the rule of its mission type. **Proposed units** shows the proposal for the selected mission in one table, nearest units first. Units already on the mission stay in the table, greyed out and marked Assigned. A unit the rule needs that no available unit fills is a row with only its type.

- Double-click a unit, or press Enter on it, to assign it; **Assign All Proposed** assigns every proposed unit (`missions.edit`).
- With `units.alarm`, assigning also alarms the unit while **Alarm Units** in the action bar is on (it starts on).
- Clicking a unit selects it: the Map focuses it and centers on it, even when its filters would hide it, and draws a dotted line from it to the mission. Click it again to clear the selection. Selecting another mission clears it too.
- Right-click a row for **Replace…** (**Pick Unit…** on a row with only its type): a dialog lists the further candidates of that type, nearest first; click one to put it in the row's place. **Undo Replacement** brings back the proposed unit. The choice lasts until the proposal is reloaded, such as when units change. A unit's menu also offers **Assign** and **Log Entry…**, an assigned unit's only **Log Entry…**.
- Proposals need the API: they are not available offline.

A unit whose position is less accurate than the widget's threshold has its distance marked with a warning and the accuracy, such as ⚠ ±450 m; one whose accuracy is unknown shows ±?. The threshold, 100 m unless set, is the widget's **Position accuracy threshold (m)** option.

Admins set up the unit types, rules and substitutions in the [AAO widgets](../runtime/README.md#aao).
