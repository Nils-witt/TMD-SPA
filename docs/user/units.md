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

## Position accuracy on the map

The units server reports how accurate each position is, as a radius. On the Map, a unit whose position is less accurate than the threshold gets an orange **!** badge and a dashed outline, and one whose accuracy is unknown a grey **?**; the tooltip gives the accuracy. Click a unit to focus it: if its position is inaccurate, the map draws the area it may be in as an orange circle. Clicking the unit again, the map beside it, or pressing Escape clears it. A unit on a mission also selects that mission. The threshold, 100 m unless set, is the Map's **Position accuracy threshold (m)** option.

## AAO proposals

The AAO (Alarm- und Ausrückeordnung) proposes units for a mission from the rule of its mission type. **Proposed units** shows the proposal for the selected mission, nearest units first.

- **Assign** assigns one unit, **Assign All** every proposed unit (`missions.edit`).
- With `units.alarm`, assigning also alarms the unit.
- Proposals need the API: they are not available offline.

A unit whose position is less accurate than the widget's threshold has its distance marked with a warning and the accuracy, such as ⚠ ±450 m; one whose accuracy is unknown shows ±?. The threshold, 100 m unless set, is the widget's **Position accuracy threshold (m)** option.

Admins set up the unit types, rules and substitutions in the [AAO widgets](../runtime/README.md#aao).
