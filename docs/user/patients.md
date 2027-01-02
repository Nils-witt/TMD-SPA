# Patients and UHS

Patients need `patients.view` and are online only: they are never stored on the device.

| Widget              | What                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| Patients in mission | The selected mission's patients: create, link, edit and delete them, and choose their transport unit |
| Patient             | Creates or edits one patient                                                                         |
| Link patient        | Finds patients by name and links them to a mission                                                   |
| Assign to UHS       | Assigns a patient to an UHS of the scope, or removes it from its UHS                                 |
| Patients in UHS     | The patients currently in one UHS, by arrival                                                        |
| Patient history     | One patient's missions with the transport unit, and UHS stays                                        |
| UHS statistics      | Occupancy, triage, medical categories and throughput of the scope's UHS, over a time window          |
| Patients            | Searches every patient by name and event, and edits them with their missions                         |

## Transport unit

In Patients in mission, the Transport column sets which unit transports a patient. It offers the units assigned to the mission (Units in mission), and the same unit can be chosen for several patients. A patient has one transport unit per mission; None clears it. A unit that is released from the mission stays as the patient's transport unit, marked _released_, until you choose another. Once the mission is closed it can no longer change. Patient history shows the transport unit of each mission. While the patient is inbound to an UHS, Patients in UHS and the UHS view show the unit too.

## UHS view

An UHS (Unfallhilfsstelle) works with its own user function. Signed in with it, the scope is fixed to the UHS's, you see only the patients currently in your UHS, and the app opens the responsive UHS view (`/m/uhs`): arrivals, check-outs and transport requests.

In the list, the bar at the left of each patient has the color of its triage category; without a category there is none. The clock at the top right shows the time since the patient arrived; an inbound patient has none. Below it, an ambulance means that a transport is requested and not finished, with the units assigned to it beside it, and an arrow into a door that the patient is inbound, with the unit that transports it beside it (its transport unit in the mission, see above).

A patient's page there has four sections. Tap a section's heading to open or close it; Transport and UHS stays start closed. The bar at the right edge has the color of the patient's saved triage category; without a category there is none. At the top, Arrived records the arrival of an inbound patient, and Check out ends the stay of a patient that has arrived and now leaves.

- **Personal data**: name and birth date, read-only. Edit opens a dialog to change them.
- **Medical emergency**: the event, the triage category and the medical category. Save stores this section.
- **Transport**: the patient's missions. _Inbound_ lists those your UHS did not request, by name and with the patient's transport unit; _Outbound_ lists the transports your UHS requested, with their status, the units assigned to them and their destination. Once the mission is closed its units are released and no longer shown. Request transport asks for a new one once the patient has arrived.
- **UHS stays**: the patient's stays in any UHS, with arrival, end and who assigned it.
