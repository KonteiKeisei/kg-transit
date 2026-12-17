# Work log

Shared between Claude Code and Codex. Newest entry at the top.
Read this before you edit. Add an entry before you start, and update it when you finish.

## 2026-12-17 14:45 | Claude | done
Task: Party rides with KG Realms (it replaced KG Cities): the party token boards as a party, its members ride; stations(scene) in the API for KG Realms' settlement travel; no boarding while KG Realms settlement trips run.
Files: scripts/ride.mjs (partyHost, partyMembers, settlementTripsUnderWay), scripts/board-dialog.mjs, scripts/main.mjs, scripts/party-handoff.mjs (stations), tests/party-rides.test.mjs, module.json (4.10.0, recommends kg-realms), package.json, README.md, WORKLOG.md (new), dist/
Result: Built dist/kg-transit v4.10.0.zip. npm test: 92 pass, 0 fail. Committed on main, not pushed, no GitHub release.
Left: Untested in Foundry. Pairs with KG Realms 0.99.34 (stations as places, Board on arrival).
