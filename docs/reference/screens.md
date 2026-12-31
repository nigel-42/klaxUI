# Screens

klaxUI talks to Klaxoff 0.2 and 0.3 through the BFF proxy. The supported Klaxoff range is `>=0.2.0 <0.4.0`.

| Screen | What it does | Klaxoff routes |
| --- | --- | --- |
| Cases | Open cases, health, ack, and resolve | `GET /core/health`, `GET /core/cases`, `GET /core/cases/{id}`, `POST /core/cases/{id}/ack`, `POST /core/cases/{id}/resolve` |
| Schedules | Topic routes. Target and ack-source pickers show `kind/name` and keep the row's numeric id while editing | `GET/PUT/DELETE /core/topics…`, `GET /core/targets`, `GET /core/ack-sources` |
| Targets | List, filter, add, edit, and delete targets of any effluent kind. Send test is a row button; other item actions are in the ⋯ menu | `GET/POST /core/targets`, `GET/PUT/DELETE /core/targets/{id}`, `POST /core/targets/{id}/actions/{name}` |
| Sources | Same list pattern for influent sources. Rotate key shows the new key once | `GET/POST /core/sources`, `GET/PUT/DELETE /core/sources/{id}`, `POST /core/sources/{id}/actions/{name}` |
| Ack Sources | Same list pattern for ack sources, including Revoke action links | `GET/POST /core/ack-sources`, `GET/PUT/DELETE /core/ack-sources/{id}`, `POST /core/ack-sources/{id}/actions/{name}` |
| Kinds | Status (`idle`, `starting`, `running`, `failed`), last error, kind settings, and Restart | `GET /core/kinds`, `GET/PUT /core/kinds/{kind}/settings`, `POST /core/kinds/{kind}/actions/restart` |
| Config & Logs | Stored settings, launch config, queues, and logs | `GET/PATCH /core/settings`, `GET /core/config`, queues, logs, prune |

Forms are rendered from `GET /core/kinds` schemas. Secrets read as `{"set": true|false}` and are never prefilled. A delete that is still referenced returns `409` with topic, severity, and level.
