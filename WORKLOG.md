# Work log

Shared between Claude Code and Codex. Newest entry at the top.
Read this before you edit. Add an entry before you start, and update it when you finish.

## 2026-12-24 08:58 | Claude | done
Task: Commit, push and release 4.11.0 (the user asked).
Files: WORKLOG.md, git and GitHub only
Result: One commit, release-4.9.0 pushed to main, GitHub release v4.11.0 (latest), with KG Cities v0.18.12.
Left: Not run in Foundry. The live server still needs the update.

## 2026-12-24 08:54 | Claude | done
Task: With KG Cities, sheet coins are US money: pp $1, gp $0.25, ep $0.10, sp $0.05, cp $0.01 (KG Cities, KG Transit and KG Refuge together).
Files: scripts/fare.mjs, editor.mjs, flight-dialog.mjs, main.mjs, config.mjs, tests/fare.test.mjs, README.md, AGENTS.md, CHANGELOG.md (new), tools/package.py, module.json, package.json, dist/
Result: Built dist/kg-transit v4.11.0.zip. npm test: 98 pass. Without KG Cities, D&D coins as before. City pack fares were already US coins, so they now charge their real price (Boston 1986 $0.75, was $0.30). dollarRate setting removed. Now V14 only, registers with ATLAS and ships release_notes.txt from the new CHANGELOG.md.
Left: Not run in Foundry, installed, committed, pushed or released. Release together with KG Cities 0.18.12.

## 2026-12-17 17:00 | Claude | done
Task: 4.10.3. The driving GM's camera stayed on the token after a ride (the ride left its list before the save, so #show never ended the camera; exposed by 4.10.2 selecting the token). Without KG Cities, a riding party's token stays selected for its players who own it, released at the end.
Files: scripts/ride.mjs (#show, holdSelection), scripts/follow.mjs (start once), scripts/main.mjs (canvasReady), tests/party-rides.test.mjs, module.json, package.json, WORKLOG.md, dist/
Result: npm test: 97 pass. Built dist/kg-transit v4.10.3.zip, pushed release-4.9.0 to main, GitHub release v4.10.3 (latest).
Left: Untested in Foundry. Players need Owner on the group actor for the selection (the user is granting it).

## 2026-12-17 16:30 | Claude | done
Task: 4.10.2. Without KG Cities: the GM's ride window no longer closes with nothing selected (KG Cities' follow-the-selection rule now only with KG Cities), the boarded party's token is selected; prices show in coins, dollars only with KG Cities.
Files: scripts/ride.mjs (followsSelection), scripts/board-dialog.mjs, scripts/fare.mjs (showsDollars, coinText), scripts/editor.mjs, scripts/main.mjs (dollarRate hint), tests/fare.test.mjs, tests/party-rides.test.mjs, module.json, package.json, WORKLOG.md, dist/
Result: npm test: 95 pass. KG Cities behaviour unchanged (its tests unchanged and passing). Built dist/kg-transit v4.10.2.zip, pushed release-4.9.0 to main, GitHub release v4.10.2 (latest).
Left: Untested in Foundry.

## 2026-12-17 16:00 | Claude | done
Task: 4.10.1 hotfix. 4.10.0 broke Board in KG Cities and KG Realms worlds: board-dialog read getFlag("kg-cities") and getFlag("kg-realms") on every member, and Foundry throws for an inactive scope.
Files: scripts/ride.mjs (isVehicle), scripts/board-dialog.mjs, tests/party-rides.test.mjs, module.json, package.json, WORKLOG.md, dist/
Result: isVehicle uses only the active module's rule and reads flags without getFlag. Test actors throw like Foundry, run as both worlds; the test fails on 4.10.0, passes now. npm test: 93 pass. Built dist/kg-transit v4.10.1.zip. Pushed release-4.9.0 to main, GitHub release v4.10.1 (latest).
Left: Untested in Foundry.

## 2026-12-17 15:30 | Claude | done
Task: Release 4.10.0.
Files: WORKLOG.md
Result: This checkout works on branch release-4.9.0, which tracks origin/main; pushed it to main (3deda04..8a86a8f). The local branch named main is unrelated old history (no merge base with origin/main): never push it. GitHub release v4.10.0 (latest) with kg-transit.zip and module.json; latest manifest reads 4.10.0.
Left: Untested in Foundry.

## 2026-12-17 14:45 | Claude | done
Task: Party rides with KG Realms (it replaced KG Cities): the party token boards as a party, its members ride; stations(scene) in the API for KG Realms' settlement travel; no boarding while KG Realms settlement trips run.
Files: scripts/ride.mjs (partyHost, partyMembers, settlementTripsUnderWay), scripts/board-dialog.mjs, scripts/main.mjs, scripts/party-handoff.mjs (stations), tests/party-rides.test.mjs, module.json (4.10.0, recommends kg-realms), package.json, README.md, WORKLOG.md (new), dist/
Result: Built dist/kg-transit v4.10.0.zip. npm test: 92 pass, 0 fail. Committed on main, not pushed, no GitHub release.
Left: Untested in Foundry. Pairs with KG Realms 0.99.34 (stations as places, Board on arrival).
