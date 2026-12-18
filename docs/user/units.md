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

## AAO proposals

The AAO (Alarm- und Ausrückeordnung) proposes units for a mission from the rule of its mission type. **Proposed units** shows the proposal for the selected mission, nearest units first.

- **Assign** assigns one unit, **Assign All** every proposed unit (`missions.edit`).
- With `units.alarm`, assigning also alarms the unit.
- Proposals need the API: they are not available offline.

Admins set up the unit types, rules and substitutions in the [AAO widgets](../runtime/README.md#aao).
