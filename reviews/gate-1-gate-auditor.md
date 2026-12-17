# Gate 1 audit: Phase 1 (Foundation), steps 1.1 to 1.9

- **Agent:** gate-auditor (fresh, did not build anything in this phase)
- **Date:** 2026-12-17
- **Commit checked:** `1650762` on `main` (same as `origin/main`), in a new worktree on `check/gate-1`
- **Live site:** https://matthewc1010.github.io/reactor-explorer/
- **Method:** I checked every criterion myself first, and wrote my own verdict down before I opened any earlier report in `reviews/`. Only then did I read the reports, to find what they missed and what was never fixed.

## Result

| | Result | Blocker | Major | Minor |
|---|---|---|---|---|
| **Step 1.9** | **PASS** | 0 | 0 | 2 |
| **Gate 1 (whole phase)** | **FAIL** | 0 | 1 | 12 |

Step 1.9 meets all four criteria, CI is green and the live site is the exact build of `main`. Steps 1.1 to 1.7 still meet their criteria.

The gate fails on one major issue in step 1.8. On `main` and on the live site, the "Whole view" button of the 3D stage sits under the sticky top bar at both sizes, so a mouse click or a tap on it hits the top bar instead. The kit's own browser test for it fails on `main`. Step 1.8 was checked at `9e76fed`, a branch that did not contain steps 1.1, 1.2 or 1.7, so the 3D stage was never checked together with the real top bar before it was ticked.

The minor issues are about the tracker and process, test robustness and CI, plus open items that dropped off the minor list.

After the fix, I will run the kit suite again on the new `main`. Gate 1 then stays open until the owner says "go". Before that, the owner should approve or reject the two change log rows that still say "no reply yet" (minor 2), and do the hand checks at the end of this report.

## Commands run

| Command | Result |
|---|---|
| `git worktree add .claude/worktrees/gate-1 -b check/gate-1 main`, then `npm ci` | 0 vulnerabilities |
| `npm run check` | Exit 0 in 38 s. Format, lint (no warnings) and type check clean. **51 test files, 1065 tests passed.** Build worked. Two notes in the output: a `require("three")` deprecation from a dependency, and the build warning that `KitPage` is 1,252.86 kB (351 kB gzip) |
| `gh run list` | Latest `main` commit `1650762`: run 50058358310, **success**. Job `check` 12:58:42 to 12:59:48, job `deploy` 12:59:56 to 13:00:07 |
| `E2E_URL=<live> npx playwright test smoke.spec.ts` | 2 passed (desktop and phone) |
| My own script against the live site (22 addresses x 2 sizes, plus 3 deep links reloaded in a fresh tab at each size) | See step 1.9 below. No errors, no failed requests, no responses of 400 or more |
| `E2E_PORT=4218 npx playwright test layout.spec.ts design-system.spec.ts smoke.spec.ts --workers=4` | **247 passed, 66 skipped, 1 failed.** The failure was a 30 s timeout in `layout.spec.ts:299` "/dev/kit lists all 13 reactors and marks the right one" (desktop). Run alone, twice each on both sizes: **4 passed** (minor 9) |
| `E2E_PORT=4218 npx playwright test kit.spec.ts --workers=1` (whole suite, 242 tests) | Stopped after 14 tests in about 30 minutes, all 14 **passed** (part A on the desktop: the four examples drawn inside the budget, each part alone, glow with power, heat colours, rods follow position, drag, wheel and Ctrl wheel). At that speed the whole suite would take several hours, so I ran a chosen subset next |
| Same, desktop, `-g "budget\|low graphics\|a click moves\|hover shows\|stands still at zero\|reduced motion: nothing"` | **18 passed, 1 failed** in 20.2 min. Failed: `kit.spec.ts:896` "a click moves the camera to the part, and "Whole view" goes back". The click on "Whole view" timed out at 240 s because `<span class="_shortName_1t12p_98">Integral PWR</span> from <header class="_bar_1ee50_1"> subtree intercepts pointer events` (major 1) |
| Same, phone, `-g "pressurised: is drawn\|loop: is drawn\|one finger sideways"` | **3 passed** in 2.5 min |
| My own script on the live `/dev/kit` (focus a part from the Parts list, then find what is under the centre of "Whole view") | Desktop: header 0 to 68 px, canvas from y = 0, "Whole view" at y = 16 to 52. Element under its centre: `SPAN._shortName_1t12p_98`, inside the header. Phone: header 0 to 56 px, "Whole view" at y = 16 to 60, element under its centre: the selector `BUTTON`, inside the header. After a click (desktop) or a tap (phone) at its centre, "Whole view" is still shown |
| `curl` of the live `index.html` against my local `dist/index.html` | Identical. Same asset names `index-AZmFXHFi.js` and `index-V2Y0Sqdt.css`, so the live site is the build of `1650762` |

Skipped tests are the desktop-only and phone-only cases, plus the screenshot tests that need `SHOTS_DIR`.

## Step 1.9: CI workflow and GitHub Pages deployment (checked only by me)

| Criterion | Result | Evidence |
|---|---|---|
| A push to `main` deploys to GitHub Pages only after every check passes | **Met** | `.github/workflows/ci.yml`: job `deploy` has `needs: check` and `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`. Job `check` runs `npm ci`, format check, lint, type check, tests and build, and uploads `dist` only on a push to `main`. Real proof that a failure blocks the deploy: runs 49837851385 (`e6a27b9`) and 50014280473 (`1793158`) failed in `npm test`, build and upload were skipped, and `deploy` was **skipped**. The deployments list from the API has no deployment for either commit. Every green `main` run since `94a4a89` has a deployment |
| The live site loads with no failed requests or console errors | **Met** | 22 addresses at 1440 x 900 and 390 x 844: home, all 13 reactor pages, the floating variant, compare, basics, glossary, `/dev/ui`, `/dev/kit` and an unknown address. No console errors, no page errors, no failed requests, no response of 400 or more. The only console messages are warnings on `/dev/kit`: `THREE.Clock` is deprecated (it comes from `@react-three/fiber`, `node_modules/@react-three/fiber/dist/events-e51d7528.esm.js:1207`, already on the minor list) and SwiftShader driver notes "GPU stall due to ReadPixels", which come from software drawing |
| A deep link works on the live site after a reload | **Met** | In a fresh tab at each size: `#/reactor/pwr`, `#/dev/kit` and `#/reactor/floating?variant=floating-lfr`, each loaded, reloaded and checked. Status 200, the address kept, the right heading ("Pressurised water reactor", "3D kit", "Floating nuclear power plant") and the right title ("Floating nuclear power plant, Offshore lead-cooled \| Reactor Explorer"). The site uses `HashRouter`, so GitHub Pages only ever serves `index.html` |
| Pull requests and other branches run the checks but do not deploy | **Met, from the workflow and the settings** | `on: push` and `on: pull_request` with no branch filter, so every branch and pull request runs `check`. The deploy job and the upload step both need a push to `main`. A second guard: the `github-pages` environment has a deployment branch policy that allows only `main` (`gh api .../environments/github-pages/deployment-branch-policies` gives one rule, `main`). I could not see a live example with today's workflow: the only branch runs (`step/1.3-types`, 15:21 and 15:29 on 2026-12-16) came before the deploy job was added, and no pull request exists. I did not push a test branch, because that would change the shared repo |

Pages settings: `build_type: workflow`, `html_url` is the live link, the repo is public and the default branch is `main`.

Step 1.9 minors: minor 7 (Playwright is not part of CI) and minor 8 (two quick pushes could deploy out of order).

## Steps 1.1 to 1.8: criteria checked again on `main` today

### 1.1 Routing, layout shell, top bar and selector: still met

| Criterion | Result | Evidence |
|---|---|---|
| All routes work, and an unknown address shows a helpful "not found" page | Met | All 22 addresses above render the right `h1`. `#/no-such-page` shows "Page not found". `layout.spec.ts` unknown address cases pass |
| Selector: 13 reactors in four families, on every page, marks the current one, works with the keyboard | Met | Desktop strip in `gate-1-pwr-desktop.png`: Today's fleet (5), Gen IV (4), SMRs and microreactors (3), Marine and floating (1). The PWR entry is marked. Selector, keyboard and Escape tests in `layout.spec.ts` pass |
| Top bar: project name links home, comparison page, GitHub repo | Met | Seen in every screenshot. "it links to the GitHub repo" test passes |
| Desktop: canvas takes most of the screen, controls right, explainer below | Met | `gate-1-pwr-desktop.png` |
| Phone: canvas on top, controls in a bottom sheet, explainer below, no sideways scrolling | Met | `gate-1-pwr-phone.png`, `gate-1-pwr-sheet-open-phone.png`. Sideways scroll tests pass |
| A deep link still works after a reload of the production build | Met | Locally in `layout.spec.ts`, and on the live site (step 1.9) |

### 1.2 Design system: still met

All seven criteria are covered by `design-system.spec.ts`, which passed in full at both sizes: slider by mouse, finger and keyboard with spoken value and unit; amber and red with words and a symbol; trend chart of the last 60 s that moves and stops when paused; glass panel; contrast of at least 4.5 to 1 on six pages; reduced motion turns transitions off. Coolant colours and the heat scale come from `src/data/theme.ts`, which the scenes also import (`src/scenes/shared/heat.ts`, `coolantLook.ts`, `glowColour.ts`). `/dev/ui` shows the components (`gate-1-dev-ui-desktop.png`, `gate-1-dev-ui-scrolled-phone.png`).

### 1.3 Data schema and stub PWR: still met

No `any` or `@ts-ignore` in `src/` or `tests/`. The only `@ts-expect-error` lines are the two in `src/data/validate.test.ts:27` and `:29`, which prove that a fact without a source or an "approximate" flag fails the type check, as the criterion asks. No React or three.js import in `src/data/` or `src/physics/`. The catalogue has 13 page ids and the floating page has two variants (14 reactors). The validator tests pass in `npm test`.

### 1.4 to 1.6 Physics: still met

The functions named in the criteria exist with the stated signatures: `createKinetics` and `stepKinetics` (`src/physics/kinetics.ts:52`, `:87`), `rodWorthPcm` and `reactivityPcm` (`src/physics/reactivity.ts:33`, `:100`), `createEngine` (`src/physics/engine.ts:118`) and `FIXED_STEP_S` (re-exported at `engine.ts:33`). The builders' tests and the physics-verifier's own tests in `tests/verify/` (kinetics, reactivity, engine, heat sink, simulation loop) all pass inside the 1065. Bad reactivity throws (`kinetics.ts:93-94`). The slowest unit test now takes 1.2 s, well inside the 5 s limit that once failed in CI (see minor 3).

### 1.7 Simulation loop: still met

`createSimulationLoop(store, physics): SimulationLoop` with `frame(elapsedMs)` and `dispose()` (`src/app/simulationLoop.ts:14-32`). On the live PWR page the simulated time runs (0:03, then 0:07) and a SCRAM gives the banner "Shut down. You shut the reactor down. Decay heat still needs cooling." with the rods' "now 0" mark (`gate-1-pwr-scram-desktop.png`). The Web Worker decision and the measured cost are in `docs/PLAN.md:36`. `tests/verify/simulationLoop.test.ts` passes.

### 1.8 Shared 3D kit: still met

`/dev/kit` draws the whole reactor example with core glow, bloom, cut vessel, fuel and rods, and reports "55 of 150 draw calls, 236,813 of 600,000 triangles" (`gate-1-dev-kit-desktop.png`). The budget is recorded in `src/scenes/shared/renderBudget.ts:11-14` and in `ROADMAP.md:169`. A scan of every `useFrame` body in `src/` found no `new`, spread, `map`, `filter` or `slice`. Repeated parts use instanced meshes (10 uses in `src/scenes/shared/`). `src/scenes/` is the same at `9e76fed` (the commit the visual-reviewer checked) and at `main`, but `9e76fed` does not contain steps 1.1, 1.2 or 1.7 (`git merge-base --is-ancestor b69330d 9e76fed` is false), so the stage met the sticky top bar for the first time in the merge `36b4f33`. Kit browser tests on `main`: 32 run, 31 passed, 1 failed (major 1). I did not run the other kit tests, about 170 that are not skipped.

| Criterion | Result | Evidence |
|---|---|---|
| `/dev/kit` shows each part on its own | Met | "can be shown alone" tests and the part B "is drawn" tests pass |
| Parts take live values through getter props | Met | Not changed since the 1.8 check (`src/scenes/` is identical) |
| Flow speed, colour, turbine and rods follow their values | Met | "stands still at zero flow and moves above it", "rods follow their position", "fuel gets warmer colours" pass |
| Hover shows a label and one line. Click focuses the camera | **Partly met** | Hover passes. A click focuses the camera, but the way back by pointer is broken: "Whole view" is under the top bar (major 1). Escape still works by keyboard |
| Low graphics and reduced motion | Met | The low graphics and reduced motion tests pass |
| No objects per frame, repeated parts instanced | Met | See above |
| Render budget set and recorded | Met | `renderBudget.ts:11-14`, and "the render budget is shown with the counts" passes |
| Looks polished at desktop and phone size | Met, with minor issues | `gate-1-dev-kit-desktop.png`, `gate-1-dev-kit-phone.png`. The top 68 px (desktop) or 56 px (phone) of the 3D stage is hidden under the top bar, which cuts off the rod drives (major 1) |

## ROADMAP.md

| Check | Result |
|---|---|
| Ticks | 1.1 to 1.8 ticked, 1.9 and Gate 1 open. 1.9 waiting for this audit is right. The 1.8 tick no longer holds in full: one of its criteria is only partly met on `main` (major 1) |
| Counts | `grep` gives 14 done and 49 in total. 14 of 49 is 28.6%, shown as 29%. 78 sub-items and 7 gates |
| Current position | Phase 1, step 1.9, next gate Gate 1. Right |
| Check links | All 15 report links resolve to files in `reviews/` |
| Criteria | Every Phase 1 step has criteria. Step 1.6 has 11, more than the 3 to 8 that section 12.2 asks for (minor 5) |
| Change log | Five rows. Three are approved by the owner. Two say "Told the owner on 2026-12-16, no reply yet" (minor 2) |
| Minor issue list | Holds most open items, but not all (minor 1) |

## Order and scope

- The tracks ran in the order section 12.6 gives, with one small exception (minor 6). 1.7 started at 09:02 on 2026-12-17, after 1.2 (ticked 08:51) and 1.6 (ticked 08:36) had passed.
- Each builder's merge touched only its own paths: 1.1 and 1.2 in `src/app/`, `src/ui/` and `src/pages/`. 1.4 to 1.6 in `src/physics/` and `tests/verify/`. 1.8 in `src/scenes/` only. 1.7 also touched `src/data/types.ts` and `src/store/`, which are the orchestrator's part of that step.
- Sections 11 and 12 in `CLAUDE.md` still match the spec word for word (checked by script). The only `CLAUDE.md` changes in this phase are the `test:e2e` command line and a wider orchestrator ownership of the shared files in `src/data/`.
- No work from Phase 2 has started. The PWR page still shows "The 3D model comes in Phase 2". No em dashes in any file outside `docs/SPEC.md`.

## Issues

### Major

**Major 1. The 3D stage on `/dev/kit` sits under the top bar, so "Whole view" cannot be clicked or tapped.** `src/scenes/dev/KitPage.module.css:1-4` makes the page `position: fixed; inset: 0`, so the canvas starts at y = 0, under the sticky top bar from step 1.1 (`src/app/TopBar.module.css:2`, 68 px on the desktop and 56 px on the phone). The "Whole view" button is placed 16 px from the top of the stage (`src/scenes/shared/Stage.module.css:165-168`), so it is fully under the bar at both sizes. A click or a tap there hits the bar (on the phone, the reactor selector button). The kit's own test `tests/e2e/kit.spec.ts:896` fails on `main`. The same overlap hides the top strip of the model, which is why the rod drives leave the top of the picture in `gate-1-dev-kit-desktop.png`. Screenshots: `gate-1-dev-kit-focused-desktop.png` and `gate-1-dev-kit-focused-phone.png` (a part is focused, and "Whole view" is not visible).

Why it got through: the 1.8 checks ran on `9e76fed`, which was never rebased onto `main` after 1.1, 1.2 and 1.7 were merged (section 12.4 asks for a rebase after each merge). The step was then merged and ticked without running the kit suite on the merged result.

Fix: the stage should start below the top bar on `/dev/kit` (scene-builder). Then run the whole kit suite on the merge result, at both sizes, before the tick. The reactor pages in Phase 2 will use the same stage, so the top bar and the stage must be checked together from now on.

### Minor

Nothing here is broken on the live site.

1. **The minor issue list in `ROADMAP.md` (lines 480 to 555) has lost some open items.** Found after reading the reports, and confirmed in today's code:
   - 1.6 physics check, minor 2: a readout that is not a number is left out, so a limit on it cannot trip. Still at `src/physics/engine.ts:321`.
   - 1.6 physics check, minor 3: a limit on a readout this reactor does not have is accepted (`engine.ts:107-109`).
   - 1.6 physics check, minor 4: the decay heat fit is wrong for less than a day at power, and the validator should refuse it. `src/data/validate.ts:72` only checks that the operating time is positive.
   - 1.6 physics check, minor 6: the comment above `createThermalModel` still says "For solid fuel and a pumped loop" (`src/physics/thermal.ts:43`), but it also serves loops with no pumps.
   - 1.1 code check, minor 2: axe reports `scrollable-region-focusable` with the phone sheet open. The checker said "check again in 2.5". `src/ui/SidePanel.tsx` still has no `tabIndex` on the sheet body.
   - 1.1 code check, minor 10: focus after a page change and the selector list still have no unit tests (partly fixed).
   - 1.3 code check, minor 1 is shortened on the list. It also named a flow slider down to -50%, a step that cannot reach the maximum, negative decimals, empty labels and the same demo button twice. I did not test which of these the validator now refuses.
   - 1.2 visual check, minor 3: on `/dev/ui` the sample signal still raises the run number before it works out the readouts, so the charts start with one old value after a reset (`src/pages/dev/sampleSignal.ts`). Dev page only.
   Add these to the list, so the phase reviews see them.
2. **Two roadmap changes are not approved by the owner** (`ROADMAP.md:564-565`): the exact SCRAM criterion for 1.6, and the "Later shared features" list. Section 11 asks for every change to be logged with the owner's approval. Ask at Gate 1. The neutron source proposal (`ROADMAP.md:553-555`) also waits for the owner.
3. **Two tick commits were pushed with CI red.** `e6a27b9` "docs: tick steps 1.4 and 1.5" ran CI 49837851385, which failed: 5 tests in `src/data/validate.test.ts` ("the types and the validator accept other designs"), because the same commit changed the types. `d498adf` fixed it one minute later. `1793158` "docs: tick step 1.2" ran CI 50014280473, which failed with `TestTimeoutError` in `src/physics/engine.test.ts` "cuts fission power in 5 s and total heat in 10 s" (5380 ms). The next push (`dc84754`) was green, and the test was made fast in `13b8a11` (step 1.7). Section 11 says to tick a step only with CI green. Run `npm run check` before pushing a tick commit that also changes rules or types, and wait for CI before the tick counts.
4. **Ticks are in a separate commit after each merge** (for example merge `36b4f33`, tick `1650762`). Section 11 says to update `ROADMAP.md` in the same commit as the merge. The effect is small, but the rule is not followed as written.
5. **Step 1.6 has 11 acceptance criteria** (`ROADMAP.md:133-143`). Section 12.2 asks for 3 to 8. Split into two lists or merge some next time.
6. **Two pieces of work started while 1.3 was still under review.** `d99a9cb` (step 1.9, the deploy) and `94a4a89` (route table) were written at 15:22, before the 1.3 fix (`8b3a44f`, 15:29) and its tick (`b9a1568`, 15:33). Section 12.6 says 1.3 comes first and alone. Neither depends on the types, so nothing had to be redone, but there is no change log entry.
7. **CI does not run the Playwright suites** (`.github/workflows/ci.yml`). A change that breaks the layout, the selector or the 3D kit could deploy with every check green. The kit suite is too slow for CI with software drawing, but `smoke.spec.ts` and `layout.spec.ts` would fit. This is a suggestion, not a 1.9 criterion.
8. **Two quick pushes could deploy out of order** (`.github/workflows/ci.yml`). The `check` job has no concurrency group, and `deploy` only queues behind the `pages` group. If an older run's checks finish after a newer one's, the older build could deploy last. Today the live site matches `main`. A `concurrency` group on the workflow with `cancel-in-progress: true` for `main` would close this.
9. **One layout test times out under load.** `tests/e2e/layout.spec.ts:299` "/dev/kit lists all 13 reactors and marks the right one" timed out at 30 s with 4 workers, while `/dev/kit` was drawing in software. Alone it passed 4 of 4. Give the `/dev/kit` cases a longer timeout, or wait for the selector before the 3D scene loads (visual-reviewer).
10. **The 3D kit chunk is 1.25 MB (351 kB gzip)** (build output). It loads only on `/dev/kit` today, but every reactor page with a scene will load the same three.js code. Keep an eye on it in 2.2 and 6.5.
11. **`/dev/kit` does not set its page title.** It shows "Reactor Explorer", while `/dev/ui` and every reactor page show "<page> | Reactor Explorer" through `usePageTitle`. `src/scenes/dev/KitPage.tsx`. Dev page only.
12. **On the phone, page text shows faintly through the control sheet.** In `gate-1-pwr-sheet-open-phone.png`, "Strengths and challenges" from the explainer shows behind "Control rods withdrawn" at the bottom of the open sheet. The sheet uses `--glass-dense` (`rgb(13 20 31 / 0.88)`) with the blur from `.glass`. This may be how software drawing handles the blur, so the owner should look on a real phone. If it shows there too, it belongs with the sheet work in 2.5.

## What the earlier reports missed or left unfixed

- No checker owned step 1.9, so the deploy rules, the branch policy and the live deep links were checked only here.
- The 1.8 reports checked `9e76fed`, which did not have the real top bar. Their kit suite passed there, but its "Whole view" test fails on `main` (major 1). No report checked the 3D stage together with the layout from 1.1.
- The two red CI runs on tick commits (minor 3) are not in any report. The 1.7 physics check made the slow tests fast, which fixed the second one.
- Open items that the reports listed but the tracker dropped are in minor 1.
- The 1.3 code check (minor 7) asked for the roadmap changes to be logged with approval. They were logged, but the approval is still missing (minor 2).
- The reports' other open items are on the list in `ROADMAP.md`, and the ones I spot checked are still open in the code: banner after SCRAM (`src/ui/status.ts`), `THREE.Clock` warning, cut off framing on `/dev/kit` (part of it is the top bar overlap in major 1), and Escape in the phone sheet.

## Screenshots (live site, `1650762`)

- `gate-1-pwr-desktop.png`, `gate-1-pwr-phone.png`: PWR page with the live engine
- `gate-1-pwr-sheet-open-phone.png`: phone sheet open
- `gate-1-pwr-scram-desktop.png`: after a SCRAM
- `gate-1-dev-ui-desktop.png`, `gate-1-dev-ui-scrolled-phone.png`: `/dev/ui`
- `gate-1-dev-kit-desktop.png`, `gate-1-dev-kit-phone.png`: `/dev/kit`, whole reactor example
- `gate-1-dev-kit-focused-desktop.png`, `gate-1-dev-kit-focused-phone.png`: `/dev/kit` with the reactor vessel focused. "Whole view" is under the top bar (major 1)

What I saw: the site looks calm and finished, in the dark "control room" style. The 3D kit is the strongest part: the cut vessel, fuel, rods and blue core glow look like a real product, at both sizes. The PWR page is honest about being a placeholder until Phase 2.

## For the owner to check by hand

Software drawing cannot judge these.

1. **Frame rate on a laptop and on a phone**, on `/dev/kit` with "Whole reactor example" and with the example loop, in normal and in low graphics. The spec asks for 60 fps on a normal laptop.
2. **Smoothness while the mouse moves slowly over the core** on a laptop. Every pointer move tests the model for hits, including the instanced fuel.
3. **Bloom and core glow on a real graphics card.** Look for single bright specks of light on the vessel walls, and see whether low graphics changes the core colour more than you like (blue to cyan).
4. **The turbine at 120% steam on a phone running near 30 fps.** It may seem to turn backwards.
5. **The phone control sheet on a real phone:** whether page text shows through it (minor 12), and whether tap, drag and the sliders feel right, especially in iOS Safari.
6. **Safari and Firefox.** Every check so far used Chromium only.
7. **The two change log rows and the neutron source proposal** (minor 2): approve or reject.
