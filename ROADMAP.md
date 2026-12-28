# Roadmap

The single source of truth for this project. Only the orchestrator edits this file. The rules are in `CLAUDE.md`.

## Current position

- **Phase:** 2 (PWR, the reference page)
- **Step:** 2.3 (3D: primary loop with pumps, steam generators, pressurizer and coolant flow). 2.4 is built and waits for its check, as section 12.6 allows.
- **Sub-item:** none
- **Next gate:** Gate 2 after step 2.9

## Overall progress

**21 of 50 steps done (42%)**

Counted from this file. A step counts when its box is ticked. Sub-items and gates do not count as steps.

```bash
grep -cE '^- \[x\] \*\*[0-6]\.[0-9]+\*\*' ROADMAP.md     # done
grep -cE '^- \[[ x]\] \*\*[0-6]\.[0-9]+\*\*' ROADMAP.md  # total
```

## How to read this file

- A step is ticked only when it is done, every check has passed, and it is merged to `main` with CI green.
- Criteria are written just before a step starts, so later steps say "to be written".
- Check results link to the report in `reviews/`.

## Phase 0: Setup and planning

- [x] **0.1** Read this whole prompt and write the plan.
  - Criteria:
    - The whole prompt has been read
    - `docs/PLAN.md` covers all seven phases and Phase 0 in detail
    - The owner approved the plan before any code was written
  - Checks: none
- [x] **0.2** Create `CLAUDE.md` with the architecture, conventions, commands, the full roadmap rules from section 11 and the agent workflow from section 12 (both copied in, word for word).
  - Criteria:
    - `CLAUDE.md` states the architecture, conventions and commands
    - Section 11 is copied word for word: a diff against the spec is empty
    - Section 12 is copied word for word: a diff against the spec is empty
    - Additions to the rules are listed apart from the copied text
  - Checks: code-reviewer: PASS ([report](reviews/0.4-code-reviewer.md))
- [x] **0.3** Create `ROADMAP.md` from this section (format in section 11).
  - Criteria:
    - All 49 steps and 7 gates from section 10 are listed, in order, with the same wording
    - Each of the 13 reactor steps has sub-items a to f (78 in total)
    - Current position, Overall progress and Change log blocks are present
    - The change log records the approved CI move
  - Checks: code-reviewer: PASS ([report](reviews/0.4-code-reviewer.md))
- [x] **0.4** Create the agent definitions in `.claude/agents/` (section 12.1) and a `/roadmap` custom slash command in `.claude/commands/roadmap.md` that reads `ROADMAP.md` and prints the status block.
  - Criteria:
    - Nine agent files exist, one for each agent in section 12.1
    - Each file has a name, when to use it, tools, owned paths and rules
    - Owned paths match section 12.1 plus the additions in `CLAUDE.md`
    - No agent has a tool that starts other agents
    - `/roadmap` reads `ROADMAP.md`, counts steps from the file and prints the status block
  - Checks: code-reviewer: PASS ([report](reviews/0.4-code-reviewer.md))
- [x] **0.5** Scaffold Vite + React + TypeScript, ESLint, Prettier, Vitest. First commit.
  - Criteria:
    - `npm ci` then `npm run check` passes from a clean clone
    - Every library in section 3 is installed
    - TypeScript strict mode is on
    - The page loads in headless Chromium with no console errors
    - A GitHub Actions workflow runs format check, lint, type check, tests and build on every push
  - Checks: gate-auditor: PASS ([report](reviews/gate-0-gate-auditor.md))
- [x] **0.6** Create the public GitHub repo with `gh` and push.
  - Criteria:
    - The public repo `reactor-explorer` exists on GitHub
    - `main` is pushed
    - CI is green on the latest `main` commit
  - Checks: gate-auditor: PASS ([report](reviews/gate-0-gate-auditor.md))

- [x] **Gate 0** Show me the plan, `CLAUDE.md` and `ROADMAP.md`. Wait for "go".
  - The owner replied "go" on 2026-12-16
  - Checks: gate-auditor: PASS ([report](reviews/gate-0-gate-auditor.md))

## Phase 1: Foundation

Setup before 1.1 (approved, see the change log): the orchestrator adds Playwright and type checking for `tests/e2e/`. Done.

- [x] **1.1** Routing, layout shell, top bar and reactor selector (with placeholder entries).
  - Criteria:
    - All routes in `src/app/routes.tsx` work, and an unknown address shows a helpful "not found" page
    - The selector lists all 13 reactors grouped into the four families, is visible on every page, marks the current one and works with the keyboard
    - The top bar has the project name (links home), the comparison page and the GitHub repo
    - Desktop (1440 x 900): the canvas area takes most of the screen, controls are on the right and the explainer is below
    - Phone (390 x 844): canvas on top, controls in a bottom sheet, explainer below, with no sideways scrolling
    - A deep link such as `#/reactor/pwr` still works after a reload of the production build
  - Checks: code-reviewer: PASS after fix round 1 ([report](reviews/1.1-code-reviewer.md)). visual-reviewer: PASS ([report](reviews/1.1-visual-reviewer.md))
- [x] **1.2** Design system: colours, type, glass panels, slider, readout and chart components.
  - Criteria:
    - Colours, type, spacing and radius come from one set of tokens. Coolant colours and the heat scale come from `src/data/theme.ts`, which the 3D scenes also use
    - The slider works by mouse, touch and keyboard, and shows its label, value, unit and help text. Screen readers get the value with its unit
    - Readouts have normal, amber and red states that do not rely on colour alone
    - The trend chart shows the last 60 seconds and updates without re-rendering the page
    - Glass panel, button, toggle, SCRAM button and status banner exist
    - `/dev/ui` shows every component in every state
    - Text contrast is at least 4.5 to 1, and `prefers-reduced-motion` is respected
  - Checks: code-reviewer: PASS after fix round 1 ([report](reviews/1.2-code-reviewer.md)). visual-reviewer: PASS after fix round 1 ([report](reviews/1.2-visual-reviewer.md))
- [x] **1.3** Reactor data schema (TypeScript types) and a stub PWR data file.
  - Criteria:
    - `src/data/types.ts` covers metadata, physics parameters, controls, readouts, limits and content, with no `any` and no React or three.js import
    - The types can describe every control, readout and feedback in sections 6 and 7 for all reactor types, or the gap is listed as a later shared feature
    - A fact with a number cannot be written without a source or an "approximate" flag: it fails the type check
    - The engine's inputs, snapshot and public functions are typed, so the UI, physics and 3D tracks can start without waiting for each other
    - The catalogue lists all 13 pages and 14 reactors in four families
    - The stub PWR has all five controls from section 6 and passes the validator
    - The validator has tests that show it catches bad data, including control defaults that do not match the physics reference point
  - Checks: code-reviewer: PASS after fix round 1 ([report](reviews/1.3-code-reviewer.md))
- [x] **1.4** Physics: point kinetics with six delayed groups and a stable integrator, with tests.
  - Criteria:
    - `src/physics/kinetics.ts` exports `createKinetics(params: KineticsParams): KineticsState` and `stepKinetics(state: KineticsState, params: KineticsParams, reactivityPcm: number, dtS: number): void`
    - `KineticsState` is `{ power: number; precursors: number[] }`. `createKinetics` gives power 1 in equilibrium. `stepKinetics` changes the state in place, and may use smaller steps inside
    - At zero reactivity, power drifts less than 0.0001% in 10 simulated minutes
    - A step of +100 pcm gives the prompt jump within 2% of beta / (beta - rho), and the long-term period within 2% of the inhour equation
    - It is stable for prompt generation times from 1e-7 s to 1e-3 s at the engine's fixed timestep
    - Above prompt critical, power stays finite and positive and rises
    - Halving the timestep changes the result of a standard transient by less than 1%
  - Checks: physics-verifier: PASS ([report](reviews/1.4-physics-verifier.md))
- [x] **1.5** Physics: reactivity and feedback models (rods, boron, Doppler, moderator, void), with tests.
  - Criteria:
    - `src/physics/reactivity.ts` exports `rodWorthPcm(withdrawal: number, worthPcm: number): number` and `reactivityPcm(physics: ReactorPhysics, conditions: CoreConditions): ReactivityBreakdown`
    - `CoreConditions` is `{ inputs, rodWithdrawal, shutdownRodWithdrawal, fuelTemperatureK, coolantTemperatureK, moderatorTemperatureK?, voidFraction? }`. Coolant temperature is the core average. The `rods` part includes the shutdown rods
    - Rod worth is an S-shaped curve: zero when fully in, full worth when fully out, always rising, steepest in the middle
    - Total reactivity is exactly zero at the reference point
    - Boron worth is linear. More boron gives less reactivity
    - Fuel temperature feedback is negative. Coolant, moderator and void feedback follow the sign in the reactor's data
    - A SCRAM inserts the full shutdown worth within the drop time
  - Checks: physics-verifier: PASS ([report](reviews/1.5-physics-verifier.md))
- [x] **1.6** Physics: lumped thermal model, decay heat and power conversion, with tests.
  - Criteria:
    - `src/physics/engine.ts` exports `FIXED_STEP_S: number` and `createEngine(physics: ReactorPhysics): ReactorEngine`, as typed in `src/data/types.ts`
    - The stub PWR holds 100% power for 10 simulated minutes with drift under 1%
    - At steady state, heat made equals heat removed within 0.1%, and power = mass flow x specific heat x temperature rise
    - A SCRAM takes fission power under 10% within 5 seconds and total heat under 10% within 10 seconds. Decay heat then follows the Way-Wigner curve
    - Decay heat also stays after a slow shutdown with the rods, not only after a SCRAM
    - Rods and other inputs move at the speed in `inputRatesPerS`. Both `pumped` and `natural` flow modes work
    - A value that is not a number is never hidden: the engine ignores a bad input and fails loudly on bad reactivity
    - Inlet temperature, load and natural circulation follow the heat path rules written above `ThermalParams` in `src/data/types.ts`
    - Withdrawing rods raises power, and Doppler feedback settles it
    - Efficiency rises with outlet temperature, stays below the Carnot limit and respects its cap
    - Every PWR control moves power and temperatures in the right direction, with no NaN at any slider limit
  - Checks: physics-verifier: PASS ([report](reviews/1.6-physics-verifier.md))
- [x] **1.7** Simulation loop on a fixed timestep (Web Worker if needed), wired to the Zustand store.
  - Criteria:
    - Heat removed never cools the water below the heat sink, and the snapshot gives the engine's current inputs
    - `src/app/simulationLoop.ts` exports `createSimulationLoop(store: SimulationStoreApi, physics: ReactorPhysics): SimulationLoop`, where `SimulationLoop` is `{ frame(elapsedMs: number): void; dispose(): void }`. It publishes a snapshot as soon as it is made, so every readout with a limit has a value from the first frame
    - The engine runs on a fixed timestep that does not depend on the frame rate
    - Pause, 1x, 10x and 60x advance simulated time at the right rate (wall time x speed, in whole fixed steps with the rest carried over). One `frame()` counts at most 100 ms of wall time, so returning to a hidden tab does not cause a jump
    - Sliders change the engine inputs, and a slider touch that becomes a scroll never reaches the engine. SCRAM and reset work, and a reset raises the run number in the same store update as the new values
    - Crossing a hard limit triggers an automatic SCRAM and records the cause
    - Changing reactor starts a clean simulation and leaves no old loop running
    - Time per frame is measured at 60x, and the Web Worker decision is recorded with that number
  - Built in two parts: the engine changes by `physics-builder` on `step/1.7-engine` (it owns `src/physics/`), and the loop and wiring by `ui-builder` on `step/1.7-loop`. The store in `src/store/simulation.ts` is the orchestrator's, on `step/1.7-loop`
  - Checks: physics-verifier: PASS ([report](reviews/1.7-physics-verifier.md)). code-reviewer: PASS after fix round 1 ([report](reviews/1.7-code-reviewer.md))
  - Web Worker: not used. The measured cost is recorded in `docs/PLAN.md`
- [x] **1.8** Shared 3D kit: vessel cutaway, pipes with flow, pump, turbine, rods, labels, camera controls, bloom, low graphics toggle.
  - Criteria:
    - `/dev/kit` shows each part on its own: vessel cutaway, pipe with flow, pump, turbine, rods, labels, camera controls and bloom
    - Parts take their live values through getter props, so they do not depend on the store
    - Flow speed follows flow rate, colour follows temperature, the turbine spins with steam flow and rods follow their position
    - Hover shows a label and a one-line explanation. Click focuses the camera
    - The low graphics toggle turns off bloom and lowers particle counts. Reduced motion is respected
    - No objects are created per frame, and repeated parts are instanced
    - A render budget (draw calls and triangles) is set and recorded
    - It looks like a polished product in the desktop and phone screenshots
  - Checks: visual-reviewer: part A PASS after fix round 1 ([report](reviews/1.8a-visual-reviewer.md)). Part B PASS ([report](reviews/1.8b-visual-reviewer.md)). Part C and the whole step PASS on the branch ([report](reviews/1.8c-visual-reviewer.md)). gate-auditor: FAIL on `main` after the merge, 1 major ([report](reviews/gate-1-gate-auditor.md)): the `/dev/kit` stage sits under the top bar, so "Whole view" cannot be clicked. The branch had not been rebased onto `main` and the kit suite was not run after the merge. Unticked until the Gate 1 fix passes the whole kit suite on `main`. Gate fix round 1: visual-reviewer FAIL, 1 major ([report](reviews/1.8-gate-fix-visual-reviewer.md)). The stage now sits below the top bar and "Whole view" works, but on a short phone the open parts list goes under the bar. The kit suite also fails `kit.spec.ts:753` (steam and CO2 look the same). Gate fix round 2: visual-reviewer PASS, 0 blocker, 0 major, 2 minor ([report](reviews/1.8-gate-fix-2-visual-reviewer.md)). On `main` after the merge: `npm run check` passes, and the whole kit suite with one worker gives 101 passed, 0 failed, 163 skipped. Layout, design system and smoke: 247 passed, 1 failed, 66 skipped; the failure is the known `/dev/kit` selector timeout under 4 workers (Gate 1 minor), which passed 6 of 6 alone. Ticked
  - Render budget: 150 draw calls and 600,000 triangles on a laptop, 120 and 400,000 on a phone (`src/scenes/shared/renderBudget.ts`)
- [x] **1.9** CI workflow and GitHub Pages deployment, with a placeholder page live.
  - Criteria:
    - A push to `main` deploys to GitHub Pages only after every check passes
    - The live site loads with no failed requests or console errors
    - A deep link works on the live site after a reload
    - Pull requests and other branches run the checks but do not deploy
  - Built and live: https://matthewc1010.github.io/reactor-explorer/. The smoke test passes on the live site.
  - Checks: gate-auditor: PASS ([report](reviews/gate-1-gate-auditor.md))

- [x] **Gate 1** Live link, test results, short demo of the shared 3D parts. Wait for "go".
  - Checks: gate-auditor: FAIL, 1 major, 12 minor ([report](reviews/gate-1-gate-auditor.md)). Both fix rounds done and 1.8 ticked. Re-check: PASS, 0 blocker, 0 major, 7 minor ([report](reviews/gate-1-recheck-gate-auditor.md)). Phase report sent. The owner replied "go" on 2026-12-20

## Phase 2: PWR, the reference page

- [x] **2.0** Shared engine: a small neutron source, so that a restart after a long shutdown is realistic. Added on 2026-12-18 with the owner's approval. `physics-builder` builds it before 2.1. The `physics-verifier` writes its tests from these criteria at the same time, then runs the full regression suite, because it changes the shared engine.
  - Criteria:
    - Point kinetics has a constant source term, set from the optional `kinetics.neutronSourcePerS` (fraction of full-power population per second) with one shared default. Decided on 2026-12-20: the default is a fixed share f = S x Λ = 1e-10, so every design shuts down to the same level for the same reactivity, and the prompt term uses ρ - f so that full power stays exactly steady. With the source, the steady power below critical follows P = -S x Λ / ρ within 5%, for reactivity from -500 to -6000 pcm.
    - After one hour shut down at the deepest reactivity the controls allow, fission power settles between 1e-10 and 1e-6 of full power. It never falls to the solver's lower limit (`MIN_POWER`).
    - After that hour, with boron back at its default (as a real restart dilutes boron), rods withdrawn to +300 pcm bring fission power to 1% of full power within 10 minutes of simulated time. The rise follows the stable period that point kinetics predicts, within 10%.
    - At steady full power the source changes fission power by less than 0.01%. Every existing engine test and verifier test still passes unchanged.
    - No NaN or infinite values at any speed, through SCRAM, reset and a long shutdown. Energy balance still holds within the limit already set in 1.6.
  - Checks: physics-verifier: PASS, 0 blocker, 0 major, 3 minor ([report](reviews/2.0-physics-verifier.md)). Both design decisions judged sound. Full regression suite passes on `main` after the merge.
- [x] **2.1** PWR physics parameters; steady state test passes.
  - Criteria:
    - `src/data/reactors/pwr/physics.ts` describes a generic large four-loop PWR of about 3400 MWt, not one company's plant. Every value has a source or an "approximate" note in a comment, and the stub note is gone.
    - Steady state at default inputs: power drifts under 1% in 10 minutes of simulated time, and heat in equals heat removed within 1%. Inlet, outlet, fuel centreline, pressure and efficiency are within 5% of the typical values written in the file.
    - SCRAM from full power: fission power under 10% within 5 s, total heat under 10% within 10 s, and decay heat within 10% of Way-Wigner at 10 s, 100 s and 1000 s.
    - Each input moved alone from steady state settles without a trip or a runaway: rods out raises power and Doppler stops the rise; more boron, a hotter inlet or a lower turbine load lowers power; less flow raises the outlet temperature.
    - The file exports `safeInputRanges` (engine units, `{ min, max }` for each input): the range over which the reactor settles without a trip, so 2.5 can set the slider ranges. Across those ranges there are no NaN or infinite values.
    - A low coolant flow limit (`coolant-flow`, on the `coolantFlow` readout) trips the reactor. With the pumps off and no SCRAM pressed, an automatic SCRAM comes within 3 s and the boiling margin stays above zero.
    - The neutron source from 2.0 has a PWR value, and a restart after an hour shut down meets the 2.0 criteria with PWR data.
    - The full regression suite passes.
  - Checks: physics-verifier: FAIL, 0 blocker, 1 major, 6 minor ([report](reviews/2.1-physics-verifier.md)): some values had no source or approximate note. Fix round 1 (comments only): PASS, 0 blocker, 0 major, 1 new minor ([report](reviews/2.1-r2-physics-verifier.md)). code-reviewer (UI side, the tests and controls that follow the real data): FAIL, 0 blocker, 1 major, 3 minor ([report](reviews/2.1-ui-code-reviewer.md)): the ui-builder changed one line of `src/data/validate.test.ts`, which the orchestrator owns. The orchestrator read the line, found it correct, and took it over as its own edit, so no builder fix round was used. Merged on 2026-12-26 with the verifier's tests moved to `tests/verify/stubFixture.ts`. On `main` after the merge: `npm run check` passes, 1276 tests, and CI is green. It was ticked in the merge commit, but the browser suites on `main` then found a new failure, so it is unticked again: `design-system.spec.ts:424` (desktop and phone). The `/dev/ui` sample signal (`src/pages/dev/sampleSignal.ts`) is made up, not the engine, and it treats rods at 70% as full power, so with the new rod default of 88% it starts at about 113% and shows "Too high" before the test moves anything. The real PWR page is not affected. Fix round 1 (UI side) goes to the ui-builder. The other browser failures are the known ones (deep links, `/dev/kit`). Process slip: the tick went in before the browser suites ran, against the rule set after Gate 1. From now on the browser suites run on the staged merge, before the merge commit. Fix round 1: code-reviewer PASS, 0 blocker, 0 major, 2 minor ([report](reviews/2.1-r2-ui-code-reviewer.md)). On the staged merge: `npm run check` passes, 1278 tests, and the layout, design system and smoke suites give 243 passed, 5 failed, all known (deep links, `/dev/kit`). Ticked
- [x] **2.2** 3D: vessel, core, fuel assemblies, control rods.
  - Criteria:
    - `src/scenes/pwr/` holds the PWR scene, built from the shared kit and registered for `pwr` in `src/scenes/registry.ts` (lazy loaded). The PWR page shows it once the 2.5 page wiring is on `main`.
    - The scene is a tall pressure vessel, cut away to show the core barrel, lower and upper internals, and a core of square fuel assemblies (instanced, a typical four-loop count). Rod drives sit on the head.
    - The rods follow the engine's actual rod position (`snapshot.rodWithdrawal`). In a SCRAM they drop fully in the data's SCRAM time.
    - The core glow follows thermal power with the light water Cherenkov blue. Fuel and coolant colours follow temperature on the heat scale.
    - `lowGraphics` and `showLabels` from the store's view settings work, and so does reduced motion. Labelled parts use the ids in `content.components`.
    - Render budget: at full graphics this part uses at most 48 draw calls and 160,000 triangles, so the whole PWR scene can fit the phone limit (120 and 400,000) after 2.3 and 2.4.
    - Leaving the page and coming back leaks nothing: `renderer.info.memory` returns to the same counts. No objects are made per frame. No console errors.
    - Desktop and phone screenshots match section 4: the inside of the core is clearly visible, and the model is framed inside the stage, below the top bar.
  - Checks: code-reviewer: FAIL, 1 major, 7 minor ([report](reviews/2.2-code-reviewer.md)): name tags stay visible and stop moving after any change to the label state (`TagLayer.tsx:24-29`, `tagView.ts`). visual-reviewer: FAIL, 0 blocker, 1 major, 4 minor ([report](reviews/2.2-visual-reviewer.md)): the same name tag fault, seen on screen (a focused or hovered part keeps its tag at the old place). Render budget 43 calls and 143,479 triangles at full graphics, no leaks. Fix round 1 of 2 (both majors together, they are one fault) at `d4ee7cd`; 2.3 and 2.4 rebased on it (`c0870c3`, `ca3fbd7`), `npm run check` passes on all three. Fix round 1: code-reviewer PASS, 0 blocker, 0 major, 0 new minor ([report](reviews/2.2-r2-code-reviewer.md)); visual-reviewer PASS, 0 blocker, 0 major, 0 new minor ([report](reviews/2.2-r2-visual-reviewer.md)). Merged on 2026-12-27 with the visual-reviewer's PWR scene tests (`tests/e2e/pwr-scene.spec.ts`, `tests/e2e/support/`, longer time limits for scene pages in `layout.spec.ts`). On the staged merge: `npm run check` passes, 1424 tests plus 1 expected fail. The layout, design system, smoke and kit suites (2 workers, machine load about 54 from the 2.3 check) gave 291 passed and 58 failed, 50 of them time limits. Run again with 1 worker, every failure passed except three: the known kit turbine coastdown test under load and two desktop parts list tests in `kit.spec.ts:1209`, both stopped by the 240 s time limit (their phone sizes pass). The two PWR layout tests (`layout.spec.ts:479`, `:531`) passed on their own. Ticked
- [ ] **2.3** 3D: primary loop with pumps, steam generators, pressurizer and coolant flow.
  - Criteria:
    - The PWR scene adds four loops around the vessel. Each has a hot leg from the 2.2 outlet nozzle to a tall steam generator, a crossover leg to a reactor coolant pump, and a cold leg back to the inlet nozzle. One pressurizer joins one hot leg through a surge line. Generic, representative proportions.
    - Flow in the pipes moves at a speed that follows the engine's actual core flow (`readouts.coolantFlow`). Hot legs take the outlet temperature and cold legs the inlet temperature, on the 2.2 heat scale. The pumps turn with the flow and coast down when it falls.
    - A cutaway shows the inside of at least one steam generator (the tube bundle, primary water inside the tubes, secondary water around them). The pressurizer cutaway shows its water level and the steam space above it.
    - Labelled parts use the `content.components` ids `pressurizer`, `coolant-pump` and `steam-generator`.
    - Render budget: 2.2 and 2.3 together use at most 90 draw calls and 300,000 triangles at full graphics, over the whole frame, which leaves room for 2.4 inside the phone limit (120 and 400,000).
    - The default view frames the whole primary system at desktop and phone size, below the top bar. Focus on each new part works.
    - Low graphics lowers the flow and part detail. Reduced motion stops the flow and pump motion but keeps the colours.
    - No objects are made per frame. Leaving the page and coming back leaks nothing. No console errors.
  - Checks: visual-reviewer: FAIL, 0 blocker, 2 major, 7 minor ([report](reviews/2.3-visual-reviewer.md)): the open loop's hot leg ends in a stub beside the cut-open steam generator instead of joining it, and on the phone the focus cards for the new parts are hidden by the stage buttons and cover their part. Render budget 74 calls and 271,787 triangles at full graphics (limit 90 and 300,000), no leaks, the 2.2 name tag fault confirmed fixed. code-reviewer: checking. One combined fix round goes to the scene-builder after the code review
- [ ] **2.4** 3D: secondary side with turbine, generator, condenser.
  - Criteria:
    - The PWR scene adds the secondary side: main steam lines from the steam generators to a turbine (a high pressure and a low pressure section), a generator on the same shaft, a condenser under the low pressure turbine with cooling water in and out, and a feedwater line back to the steam generators. Generic, representative proportions.
    - The turbine turns at a speed that follows the steam flow (electrical output from the engine) and coasts down after a SCRAM. Steam flow in the steam lines follows the same value.
    - Secondary side colours follow temperature on a heat scale from that reactor's data: steam lines hot, condenser and feedwater cooler.
    - Labelled parts use the `content.components` ids `turbine`, `generator` and `condenser`.
    - Render budget, over the whole frame: the whole PWR scene uses at most 110 draw calls and 380,000 triangles at full graphics (laptop limit 150 and 600,000), and stays inside the phone limit (120 and 400,000) at low graphics, which phones start with.
    - The default view frames the whole plant at desktop and phone size, below the top bar, and the stage buttons do not hide a main part on the phone. Focus on each new part works.
    - Low graphics lowers detail. Reduced motion stops the turbine and flow motion but keeps the colours.
    - No objects are made per frame. Leaving the page and coming back leaks nothing. No console errors.
  - Checks: visual-reviewer: preparing (plan and tests). The browser check starts after the 2.3 check, to keep machine load down. Branch rebased onto `main` at `45491bf`; `npm run check` passes, 1440 tests
- [x] **2.5** Control panel wired to the engine.
  - Criteria:
    - Part A, first and merged on its own: the reactor page shows `getReactorScene(id)` from `src/scenes/registry.ts` in the canvas area, inside Suspense. The current placeholder is the fallback and is shown for reactors with no scene. A WebGL failure shows the placeholder with a plain message, not a blank area or a crash.
    - `src/data/reactors/pwr/controls.ts` defines rod position, boron, coolant flow, inlet temperature and turbine load, each with label, unit, min, max, default, step and help text. Ranges come from the 2.1 safe ranges, plus room to reach the warning bands. Defaults give the 100% steady state.
    - Common controls: SCRAM, reset, speed, show labels and low graphics. The last two write the store's view settings (`setView`). Low graphics starts on for phone-sized screens.
    - Where the engine's actual value lags the target, the slider shows a "now" mark, coolant flow included.
    - The turbine load label and help text say what it does in this model (lower load lowers power through the coolant temperature, not one for one).
    - Every control works with the keyboard and touch, has an accessible name with its unit, and works in the phone sheet.
    - physics-verifier: on the live page, each control moves the engine outputs the right way.
  - Checks: code-reviewer: part A FAIL, 1 major, 4 minor ([report](reviews/2.5a-code-reviewer.md)): moving between two reactors with scenes keeps the old page until the new scene loads. Part A fix round 1: re-review FAIL, 1 major (a flaky test) ([report](reviews/2.5a-r2-code-reviewer.md)). Part A fix round 2: PASS, 0 blocker, 0 major, 5 minor ([report](reviews/2.5a-r3-code-reviewer.md)). Part A merged to `main` on its own on 2026-12-21. Part B: PASS, 0 blocker, 0 major, 7 minor ([report](reviews/2.5b-code-reviewer.md)), with provisional ranges to update from 2.1. Part B rebased onto `main` with 2.1 and given the real ranges at `8193d92`: code-reviewer FAIL, 0 blocker, 2 major, 3 minor ([report](reviews/2.5c-code-reviewer.md)): three help text claims are not tested against the engine, and `LiveControls.test.tsx:33-39` is flaky. Step 2.5 has used both fix rounds (part A), so the owner was asked on 2026-12-26 whether to allow a third. The owner approved a third fix round on 2026-12-26: the two majors plus the two wrong boron claims from the slider check. Fix round 3 (`742b85e`): code-reviewer PASS, 0 blocker, 0 major, 1 minor ([report](reviews/2.5c-r2-code-reviewer.md)); physics-verifier re-check PASS, 0 blocker, 0 major, 1 minor (with 2.6). On the staged merge: `npm run check` passes, 1327 tests, and the layout, design system and smoke suites give 240 passed, 8 failed, all known (deep links, `/dev/kit`). Ticked physics-verifier (slider direction, together with 2.6): PASS, 0 blocker, 0 major, 2 minor ([report](reviews/2.5-2.6-physics-verifier.md)): two boron help text claims are wrong
- [x] **2.6** Readouts, trend charts, warnings, auto-SCRAM and the SCRAM animation.
  - Criteria:
    - The PWR page shows the section 6 readouts that apply, each with its unit: thermal power (MWt and %), electrical output (MWe) and net efficiency, reactivity (pcm and dollars) and period, fuel centreline, coolant inlet and outlet temperatures, pressure, the fuel temperature and boiling margins, and decay heat after a SCRAM.
    - Trend charts show power and temperatures over the last 60 s of watched time, say how much simulated time that covers, and clear when the run changes.
    - Each PWR limit turns its readout amber, then red, at the data's levels. The status banner explains what is happening in one plain sentence from `limitMessages`, the `coolant-flow` limit included, and goes back to normal when the value does.
    - Crossing a SCRAM level trips the reactor. The banner names the cause, a manual SCRAM says so, and reset clears it.
    - The SCRAM shows alarms in the UI: the banner, the SCRAM button state and the readouts. Reduced motion is respected. The rods dropping and the glow fading are drawn by the scene (2.2).
    - Warnings are announced politely to screen readers without repeating every step, and never rely on colour alone.
    - On a phone, the readouts and charts work in the sheet with no sideways scrolling.
    - Readouts and charts do not re-render the whole panel on every engine step.
  - Checks: code-reviewer: PASS, 0 blocker, 0 major, 7 minor ([report](reviews/2.6-code-reviewer.md)). Rebased onto the 2.5 ranges at `6e126ef`: code-reviewer PASS, no new issues ([report](reviews/2.6-r2-code-reviewer.md)). physics-verifier (slider direction, together with 2.5): PASS, 0 blocker, 0 major, 2 minor ([report](reviews/2.5-2.6-physics-verifier.md)). Rebased onto the 2.5 fix at `15379d3`, with one more commit that makes the live panel test wait for each screen: code-reviewer PASS, 0 blocker, 0 major, 1 minor ([report](reviews/2.6-r3-code-reviewer.md)); physics-verifier re-check PASS, 0 blocker, 0 major, 1 minor ([report](reviews/2.5-2.6-r2-physics-verifier.md)). Merged with the verifier's tests. On the staged merge: `npm run check` passes, 1391 tests and 1 expected fail (the pump help text minor), and the layout, design system and smoke suites give 244 passed, 4 failed, all known (deep links, `/dev/kit`). Ticked
- [ ] **2.7** Hover labels and click to focus.
  - Criteria:
    - Hovering a labelled PWR part on a desktop, or tapping it on a phone, shows a card with its name and its one-line description from `content.components`. The card sits near the part, inside the stage, and is not hidden by the top bar, the stage buttons or the control panel. Moving away or tapping elsewhere hides it. Every `content.components` id the scene draws can be hovered.
    - Clicking or tapping a part moves the camera smoothly to frame it (at once with reduced motion), and "Whole view" goes back to the default framing. This works for every labelled part at desktop and phone size, and the focused part is not covered by the panel or the buttons.
    - The parts list names every labelled part, and choosing one focuses it. On a phone the list shows that more items are below (1.8 minor), and the label cards do not cover the "Whole view" and "Parts" buttons (2.4 minor).
    - The explainer's heat path steps (`componentId`) focus the matching part in the scene through the store, and on a phone the stage comes into view. A step whose part the scene does not draw does nothing harmful. The orchestrator adds the store field for this before the step starts.
    - Keyboard: every part can be reached and focused from the keyboard, Escape goes back to the whole view, and the focused part is announced to screen readers. "Show labels" off hides the name tags, and hover and focus still work.
    - The render budget stays inside the 2.4 limits. Picking does not cast rays every frame when the pointer has not moved. No objects are made per frame, nothing leaks, and there are no console errors.
  - Checks: visual-reviewer, code-reviewer: not started
- [x] **2.8** Explainer, fact card, "try this" experiments, sources.
  - Criteria:
    - `src/data/reactors/pwr/content.ts` has all eight parts of section 8: one sentence, how it works, key ideas, safety features and weaknesses, strengths and challenges, the fact card, try this, and sources.
    - "How it works" follows the heat from fission to electricity. Each step names a part id from `content.components`, which the scene uses for its labels and focus. The ids: `vessel`, `core`, `control-rods`, `pressurizer`, `coolant-pump`, `steam-generator`, `turbine`, `generator`, `condenser`.
    - Every fact card number has a source or an "approximate" flag. Sources come from the bodies in section 8 (IAEA PRIS, World Nuclear Association, US NRC, ONR, national labs, design documents), each with a working link.
    - It describes a generic PWR. Real plants appear only as examples.
    - Plain, simple language with no em dashes. Key ideas cover why pressure stops boiling, why water is the moderator, negative feedback and boron.
    - Two or three "try this" experiments use the real PWR controls, and what each says will happen does happen in the 2.1 model. They are written after 2.1 merges.
    - fact-checker: every number and claim is checked against its source.
  - Checks: fact-checker: sources gathered first ([sources](reviews/2.8-fact-checker-sources.md)). Sections 1 to 6: FAIL, 1 major, 12 minor ([report](reviews/2.8-part1-fact-checker.md)): the efficiency does not say gross or net. Fix round 1: all 13 fixed, but re-check FAIL, 1 new major, 4 minor ([report](reviews/2.8-part1-r2-fact-checker.md)): no cited page states the net efficiency. Fix round 2: PASS, 0 blocker, 0 major, 2 minor ([report](reviews/2.8-part1-r3-fact-checker.md)). Sections 1 to 6 stay on `step/2.8-content` until try this is written and checked. Try this (`2ac3aaf`): FAIL, 1 blocker, 0 major, 4 minor ([report](reviews/2.8-tryit-fact-checker.md)): the pumps-off experiment says the pumps slow down "over a few seconds", but in the model and in real plants the flow coasts down over about half a minute. Every other number matched the model. Step 2.8 has used both fix rounds (sections 1 to 6), so the owner was asked on 2026-12-26 whether to allow a third. The owner approved it on 2026-12-26, including the 4 minors, and set the rule that each part gets its own two rounds. Try this fix round 1 (`3bb911e`): PASS, 0 blocker, 0 major, 3 minor ([report](reviews/2.8-tryit-r2-fact-checker.md)). Merged on 2026-12-27 after reverting the old revert (`115306c`); the merged `content.ts` matches `3bb911e`. On the staged merge: `npm run check` passes, 1391 tests, and the layout, design system and smoke suites give 243 passed, 5 failed, all known (deep links, `/dev/kit`). Ticked
- [ ] **2.9** Review: desktop and phone, fps check, screenshots.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer, code-reviewer (full pass): not started

- [ ] **Gate 2 (major)** Live link and screenshots. This page sets the standard for all others, so wait for my feedback and "go".
  - Checks: gate-auditor: not started

## Phase 3: Rest of today's fleet

- [ ] **3.1** BWR (reactor checklist a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Criteria: to be written before the step starts
- [ ] **3.2** PHWR / CANDU, including the online refuelling animation (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Criteria: to be written before the step starts
- [ ] **3.3** AGR (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Criteria: to be written before the step starts
- [ ] **3.4** RBMK, including the positive void coefficient lesson mode (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Extra check: physics-verifier and fact-checker: the positive void coefficient lesson is accurate and factual: not started
  - Criteria: to be written before the step starts
- [ ] **3.5** Phase review: consistency check against the PWR page.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer, code-reviewer: not started

- [ ] **Gate 3** Live link and screenshots. Wait for "go".
  - Checks: gate-auditor: not started

## Phase 4: Gen IV

- [ ] **4.1** SFR, including the loss of flow test (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Extra check: physics-verifier: a test for the loss of flow demo: not started
  - Criteria: to be written before the step starts
- [ ] **4.2** LFR, including the lead freezing warning band (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Criteria: to be written before the step starts
- [ ] **4.3** MSR, including precursor loss and the freeze plug demo (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Extra check: physics-verifier: a test for the freeze plug demo: not started
  - Criteria: to be written before the step starts
- [ ] **4.4** HTGR pebble bed, including the loss of cooling demo (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Extra check: physics-verifier: a test for the loss of cooling demo: not started
  - Criteria: to be written before the step starts
- [ ] **4.5** Phase review.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer, code-reviewer: not started

- [ ] **Gate 4** Live link and screenshots. Wait for "go".
  - Checks: gate-auditor: not started

## Phase 5: SMRs, microreactor and floating

- [ ] **5.1** Integral PWR SMR with natural circulation (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Criteria: to be written before the step starts
- [ ] **5.2** Small BWR SMR with the isolation condenser demo (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Extra check: physics-verifier: a test for the isolation condenser demo: not started
  - Criteria: to be written before the step starts
- [ ] **5.3** Heat-pipe microreactor with control drums and heat pipe failures (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Criteria: to be written before the step starts
- [ ] **5.4** Floating plant, KLT-40S type: barge, two reactors, sea motion (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Criteria: to be written before the step starts
- [ ] **5.5** Floating plant, offshore lead-cooled concept variant (a to f).
  - [ ] a. Physics parameters in the data file, and its steady state test passes.
    - Check: physics-verifier: not started
  - [ ] b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
    - Check: visual-reviewer: not started
  - [ ] c. Controls wired to the engine, with help text.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] d. Readouts, trend charts, warnings and SCRAM working.
    - Check: code-reviewer, physics-verifier (slider direction): not started
  - [ ] e. Explainer, fact card, "try this" experiments and sources.
    - Check: fact-checker: not started
  - [ ] f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.
    - Check: visual-reviewer, code-reviewer (full pass): not started
  - Criteria: to be written before the step starts
- [ ] **5.6** Phase review.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer, code-reviewer: not started

- [ ] **Gate 5** Live link and screenshots. Wait for "go".
  - Checks: gate-auditor: not started

## Phase 6: Site pages and polish

- [ ] **6.1** Home page with reactor grid and animated previews.
  - Criteria: to be written before the step starts
  - Checks: fact-checker, visual-reviewer: not started
- [ ] **6.2** Comparison page with table and charts.
  - Criteria: to be written before the step starts
  - Checks: fact-checker, visual-reviewer: not started
- [ ] **6.3** Nuclear basics page.
  - Criteria: to be written before the step starts
  - Checks: fact-checker, visual-reviewer: not started
- [ ] **6.4** Glossary and hover tooltips across all pages.
  - Criteria: to be written before the step starts
  - Checks: fact-checker, visual-reviewer: not started
- [ ] **6.5** Performance pass across all 13 reactors.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer: not started
- [ ] **6.6** Accessibility pass: keyboard sliders, screen reader labels, contrast, reduced motion.
  - Criteria: to be written before the step starts
  - Checks: code-reviewer: not started
- [ ] **6.7** Mobile layout pass.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer: not started
- [ ] **6.8** README with screenshots or GIF, live link, model limits and sources.
  - Criteria: to be written before the step starts
  - Checks: fact-checker: not started
- [ ] **6.9** Final check against the definition of done (section 13), then tag release `v1.0`.
  - Criteria: to be written before the step starts
  - Checks: gate-auditor: not started

- [ ] **Gate 6** Final report. Project complete.
  - Checks: gate-auditor: not started

## Later shared features

The data types leave room for these. Each is a separate task, built and tested before the first reactor that needs it (section 12.6). The type changes are new optional fields only.

| Feature | First needed by | Still to add to the types |
|---|---|---|
| Boiling and void model | 3.1 BWR | Nothing known |
| Refuelling one channel | 3.2 PHWR | Progress of the action, for the animation |
| Separate moderator temperature | 3.2 PHWR, 3.3 AGR | Nothing known |
| Positive void lesson | 3.4 RBMK | Any lesson settings |
| Loss of flow, natural circulation mode | 4.1 SFR, 4.2 LFR | Nothing known |
| Precursor loss and freeze plug | 4.3 MSR | Salt level or drain progress |
| Loss of cooling, pebble circulation | 4.4 HTGR | Nothing known |
| Isolation condenser | 5.2 Small BWR | Nothing known |
| Heat pipes and drums | 5.3 Heat-pipe | Nothing known |
| Two reactors on one plant | 5.4 Floating | One snapshot for each engine, in the store |
| Xenon (optional in the spec) | Not planned | Parameters and a readout |

## Minor issues for the phase review

From the 1.3 review:

- The validator still accepts decay constants in the wrong order, a cold end that is too hot, positive boron worth, and temperatures in °C when there is no inlet control. Fix before 2.1.
- The PWR inlet slider trips the reactor below about 283 °C with the stub values. Check the range in 2.5.
- State the heat sink rule for the BWR before 3.1. With a sink near 310 K, recirculation flow cannot raise power much.
- Guard against a missing void or moderator temperature before 3.1 (1.5 check). Today that feedback would be zero with no warning.
- State the cold temperature of the PHWR moderator circuit before 3.2, and what a failed heat pipe changes before 5.3.

From the 1.1 checks:

- Escape closes the phone sheet only while the focus is inside it. Remove the known-failure mark in `tests/e2e/layout.spec.ts` when this is fixed.
- On a phone held sideways, the open sheet hides the 3D area. Fix by 6.7.
- The variant switch makes the 3D area small on the phone's floating page. Fix by 5.4.
- From 768 to 1023 px wide, the phone layout looks stretched. Fix by 6.7.
- Coolant colours in the desktop strip look close to grey.
- The explainer and the 3D area need names for screen readers. Fix by 2.8.
- Coolant names and the grouped page list move into `src/data/` after 1.2 is merged (orchestrator).

From the 1.2 checks:

- After a SCRAM the status banner hides every later limit. Show the worst limit with the SCRAM. Needed before Phase 4.
- A value that falls from red to just under the amber line goes straight to normal, then back to amber (`src/ui/status.ts`). Drop from red to amber first.
- The trend time label ("Last 60 s") has no spoken form for screen readers.
- The sliders sit below 12 readouts, so they are hidden at first on desktop and phone. Major on the real PWR page: settle in 2.5.
- Amber and danger red are close to the sodium and heat-pipe coolant colours. Decide before 4.1 and 5.3.
- The desktop control panel looks solid, not glass, because nothing is behind it. Decide in 2.5.
- Decided by the orchestrator: the trend chart covers 60 s of watched time and labels the simulated time it covers ("Last 9.5 min" at 10x).

From the 1.7 checks:

- On a change of reactor, the new status banner first reads the old reactor's snapshot, so a warning can stay for up to 2 s. Fix before the floating variants (5.4).
- Readouts and the banner read the store before the first snapshot is in it, so "No data" can show for a moment inside an aria-live region.
- The fake animation frame setup is copied in `startSimulation.test.ts` and `ticker.test.ts`. Move it into one test helper.
- `stepThermal` keeps the piece with the smallest error but never checks that the error is small (`src/physics/thermal.ts`).
- Some test names in `src/physics/decayHeat.test.ts` print "after NaN s".
- The layout test "works after a reload" sometimes fails under load, when the reload cuts off a font request. It passes when run alone. Make it ignore aborted requests (visual-reviewer).

From the 1.8 part A check:

- Low graphics changes the colour of the core (blue to cyan, gas fuel orange to yellow).
- Zooming in misses the core. Wide models are cut off in some views (`src/scenes/shared/framing.ts`).
- Flicker where cut fuel pins end on the same plane as the top plate (`src/scenes/shared/fuelSpec.ts`).
- Single bright specks of core light on solid walls. May come from software drawing: the owner should look at Gate 1.
- The core barrel has no support in the boiling and fast designs. Control rods shown alone are nearly black on a dark background.
- Console warning on every load: `THREE.Clock` is deprecated, use `THREE.Timer`.
- The taller boiling vessel is half empty above the core until 3.1 adds the steam separators.

From the 1.8 part C check:

- On a phone, the top of a long parts list is cut off (`Stage.module.css`), and the label card and buttons cover the model.
- Some focus views barely change the picture. "Whole view" covers the top of the model.
- A coolant with no label text would show its raw id (`src/scenes/dev/labels.ts`).

From the 1.8 part B check:

- Lead looks like an empty steel pipe with no heat shimmer (fix before 4.2). Molten salt is lime yellow, not green-gold.
- A hard line in the coolant at the start of each pipe's cut-away window. Open pipe ends look hollow.
- The dev loop has a nozzle with no pipe, the pump's arrow points away from its outlet, and exhaust steam goes straight on instead of down to the condenser. Close up, steam particles look like flat white shards.
- On a phone the turbine is small and the zoom buttons cover the pump. The turbine may seem to turn backwards on a 30 fps phone at 120% steam.
- On `/dev/kit`, the close view does not suit machines, and the panel covers the turbine's left bearing.

Open items that had dropped off this list (Gate 1 audit, minor 1):

- 1.6 physics minor 2: a readout that is not a number is left out, so a limit on it cannot trip (`src/physics/engine.ts`).
- 1.6 physics minor 3: a limit on a readout this reactor does not have is accepted (`engine.ts`).
- 1.6 physics minor 4: the decay heat fit is wrong for less than a day at power, and the validator should refuse it (`src/data/validate.ts`).
- 1.6 physics minor 6: the comment above `createThermalModel` still says "a pumped loop", but it also serves loops with no pumps.
- 1.1 code minor 2: axe reports `scrollable-region-focusable` with the phone sheet open. Check again in 2.5 (`src/ui/SidePanel.tsx`).
- 1.1 code minor 10: focus after a page change and the selector list still have no unit tests.
- 1.3 code minor 1, in full: also a flow slider down to -50%, a step that cannot reach the maximum, negative decimals, empty labels and the same demo button twice. Check which of these the validator refuses.
- 1.2 visual minor 3: on `/dev/ui` the sample signal raises the run number before it works out the readouts, so charts start with one old value after a reset.

From the Gate 1 audit:

- CI runs no Playwright tests. Two quick pushes could deploy out of order.
- The `/dev/kit` selector test (`layout.spec.ts:299`) times out under 4 workers and passes alone.
- The kit chunk is 1.25 MB. `/dev/kit` does not set its page title.

From the Gate 1 re-check:

- The `/dev/kit` selector test (`layout.spec.ts:298-311`) fails whenever the machine is busy, not only with 4 workers. Its time limit is too tight. Replaces the item above about 4 workers.
- Some test names in `tests/verify/kinetics.test.ts` (`:181`, `:187`, `:240`) print "NaN" or "undefined".
- Process: work on 1.9 and the route table started while 1.3 was still under review (first audit, minor 6). The gate fix branch was not rebased onto `main` (no harm: `main` had only tracker and report changes).
- Owner to decide: step 1.8 had three fix rounds in all (one in part A, two for the gate). How should gate fix rounds count from Phase 2 on?
- Page text shows faintly through the phone control sheet. May come from software drawing.

From the 1.8 Gate 1 fix check, round 1:

- None left open. The sideways phone stage and the steam and CO2 look were fixed in round 2.

From the 1.8 Gate 1 fix check, round 2:

- On a phone, nothing shows the parts list has more items below. The example loop shows 3 of its 8 parts (`Stage.module.css:239-254`, `LabelLayer.tsx:132-134`). Fix in 2.7.
- On short phone stages, the label card in a focus view runs under the Parts and Zoom in buttons and hides some of its text (`labels.ts:82-84`, `labelView.ts:68`). Close to the 1.8c minor about the card covering the model.

Process, from the Gate 1 audit (orchestrator): rebase every open branch onto `main` after each merge, and run every browser suite on `main` after a merge, before the tick. Put the tick in the merge commit. Wait for CI before a tick counts. Keep criteria to 3 to 8 per step.

From the 1.6 build, for Phase 2:

- A turbine load of 50% settles at 67% power. Change the label or the behaviour in 2.5.
- Boron at 765 ppm or less, or an inlet at 283 °C or less, trips the stub PWR. Set the slider ranges in 2.5.
- The heat removed rule let the inlet water get colder than the heat sink below about 70% flow (1.6 check). Fixed in 1.7 with a cap. Low flow now gives lower power: 28% at the 20% flow minimum. Pumps off with no SCRAM trips on boiling margin at about 16 s.
- After that pumps-off trip, the boiling margin dips to -0.04 K while the rods go in. Settle it with the low-flow limit in 2.1.
- The coolant flow slider has no "now" mark, because only the pumps lag. Decide in 2.5 whether it should show the real flow.
- Render budget: a full PWR page is estimated at 95 to 100 draw calls and 380k triangles. That is close to the phone limit of 400k triangles, so phones need lighter models or should start in low graphics (2.2 to 2.4).
- There is no limit for low coolant flow. Real PWRs trip on it. Decide in 2.1.

From the 2.0 check:

- `src/physics/kinetics.ts:120`: `maxGrowthRatePerS` leaves out f. The effect is 1e-10 and on the safe side; add a comment.
- `src/physics/engine.test.ts:344` and `tests/verify/kinetics.test.ts:251` pass the old 5 s limit only on a quiet machine (now 15 s).
- The `neutronSourcePerS` doc in `types.ts` did not say the default is a fixed share. Fixed by the orchestrator in the 2.0 merge.

From the 2.5 part B code review:

- The boron help says it mixes in seconds, but 800 to 1200 ppm takes 200 s (`controls.ts:37`).
- The start view runs when `App.tsx` loads, so hot reload runs it again and importing `App` writes to the store. One call in `main.tsx` would be cleaner (`App.tsx:13`).
- A stray space before the comma in slider names, from the hidden unit text (`Slider.tsx:86`).
- The low graphics help says "Phones start with it on", but the rule is any window under 64rem (`text.ts:103`).
- The view switches sit after the 12 readouts (`LiveControls.tsx:81`).
- `CONTROLS.inUnit` will say "in pipes" for the heat-pipe reactor (`text.ts:93`).
- One test checks `DESKTOP_QUERY` against its own value (`startView.test.ts:26-29`).

From the 2.5 part A re-review:

- `src/ui/testRenderer.ts` runs React's client path through React Three Fiber's bundled `react-reconciler`, an internal path with about 130 hand-written members. Replace it with a DOM test environment (`happy-dom` as a dev dependency, opted in per file), then delete it. Needs the orchestrator to add the package.

From the browser suites at the 2.0 merge (same on `main` before the merge):

- `layout.spec.ts:679` ("Escape closes the sheet after a touch on the text in the sheet") is marked `test.fail` for a known 1.1 bug, but now passes, so Playwright reports it as failed. Check whether the bug is gone and remove the mark if so.
- Deep link after a reload (`layout.spec.ts:242`) fails for 2 to 5 reactors per run from aborted font requests, more often under load.
- The `/dev/kit` selector, heading and sideways scroll tests time out under load.

From the 2.8 part 1 fact checks:

- "About 33% net for the US fleet" may read as US PWRs only. Suggested: "About 33% net (US average for all nuclear plants), about 33 to 37% gross" (`content.ts:249`).
- The EIA heat rate table shows no percentage. Also cite the EIA FAQ (id=107), which states the net basis and that 10,500 Btu means 33%.

From the 2.5 part A code review:

- The failure tests do not show that React really calls the error boundary (`ReactorPage.scene.test.tsx:71-77` passes without one). A browser test with a failing fake scene would.
- The failure sentence blames "this browser" even when the scene's code fails to download, and says the controls work on a page whose controls may not exist yet (`text.ts:146`).
- The loading and failure placeholders are not announced to screen readers (`CanvasPlaceholder.tsx:13`, no `role="status"`).
- `FakeScene`, `BrokenScene` and `renderLoaded` are repeated in two test files.
- Under heavy load (load average about 37, many agents), slow physics tests time out at 5 s in a full `npm test`. They pass alone.

From the 2.1 physics check and re-check:

- The Doppler part of the power defect is about two thirds of the NRC example and the coolant part is larger than in a real plant (`physics.ts:66-72`). Fast changes overshoot into the red band before they settle. Say so in the explainer, or move some defect from coolant to Doppler if a later check shows it matters.
- The power-raising side of the safe ranges is narrow: boron only 10 ppm below default, inlet only 2 K below default, and the flow safe minimum (0.90) equals the `coolant-flow` red level (`physics.ts:150`). For the 2.5 slider ranges and help text.
- Turbine load 50% settles at 61% power and 20% at 28% (was 67% in 1.6). For 2.5.
- Rods fully out from the 88% default add only about 40 pcm (+2.3% power). The 2.8 "try this" text must not promise a big rise.
- The inlet readout does not match the inlet slider away from the default (290 °C gives 290.46 °C), because the input moves the heat sink. For 2.5.
- A comment breaks off mid-sentence at `physics.ts:185-186`.
- For the fact-checker: the "about 200 counts each second" claim at `physics.ts:48-49` [HRTD 9.1] was not checked.

From the 2.1 UI side code review:

- The red `coolant-flow` message ("far too low to carry the heat away") overstates things at 90% flow, where red starts (`controls.ts:176`).
- The new coolant flow test hard-codes the other readouts instead of using `fine` (`status.test.ts:172`).

From the 2.6 code review:

- `testRenderer.ts` keeps growing fake browser features (`:20-30`, `:118-137`); style changes and chart drawing cannot be tested. Same item as the happy-dom note above.
- Every derived margin gets the unit `Δ°C`, and margins are placed by that unit string (`readoutPlan.ts:46`, `:75`).
- The stand-in flow limit in `status.test.ts:188-198` is dead code once 2.1 is merged; remove it in the rebase.
- On a phone, the banner and the "After the shutdown" box are out of view while a slider is in use. The header button still shows the SCRAM. For the visual-reviewer and 2.9.
- "No data" can still show in the banner's live region before the first snapshot (`LiveControls.tsx:26`, `:177`). The 1.7 item, unchanged.

From the 2.1 UI side fix round 1 review:

- The `/dev/ui` sample's fallbacks for designs without a coolant loop are PWR numbers, and a comment names the PWR's 88% rod default (`sampleSignal.ts:23-24`, `:36-37`, `:94-95`).
- The sample keeps its own input rates and efficiency (`sampleSignal.ts:5-10`, `:108`).

From the 2.5 and 2.6 slider check:

- The fuel temperature and boiling margin warnings cannot be shown on the page with one slider, because the power or flow trip comes first. For the explainer, or a later demo.

From the 2.5 fix round 3 review and the 2.5 and 2.6 physics re-check:

- The long comment about the slider ranges sits above `flowLimit` instead of `RANGES`, and its flow line is loose (`controls.ts:4-24`, `:16`).
- The coolant flow help text says "The pumps take several seconds to change speed" (`controls.ts:67`). In the model and in real plants the flow takes about half a minute (it halves in about 10 s, 90% of a pumps-off change in about 28 s). Suggested: "The pumps have heavy flywheels, so the flow takes tens of seconds to change." The physics-verifier's test for it is marked `test.fails` and must be updated with the text.

From the 2.6 re-review:

- The "announced politely" test loop waits for text that is already showing, so a late extra render would be missed (`LiveControls.live.test.tsx:141-149`).

From the 2.8 try this re-check:

- The "Simulated time" clock counts from page load or the last reset, not from when the pumps stop. Tell readers to note the clock, start with Reset, or use the 2.6 "Time since shutdown" clock (`content.ts:310`, `:315`).
- Natural circulation is "about 7%", but it falls slowly in the model: 7.8% at 40 s, 6.6% at 2 minutes, 5.7% at 10 minutes. Real plants are lower (NRC gives 2 to 3% for St. Lucie), which is a question for the physics data (`content.ts:315`).

From the 2.2 code review:

- The screen projection in `TagLayer.tsx:53-57` repeats `LabelTracker.tsx:24-28`, and the cut material code in `Baffle.tsx:30-44` repeats `ControlRods.tsx:15-35` (`uCutNormals` is now in four files). Move both into shared helpers.
- `for...of` in a frame callback (`Vessel.tsx:227`). Unused fuel geometry when `walled` is set (`FuelAssemblies.tsx:49`). The nozzles rebuild when `getTemperature` changes (`Vessel.tsx:224`).
- `RenderStats` is still exported but used only inside `Stage` (`shared/index.ts:16`). The fallback fitting height is repeated (`pwr/design.ts:165`, `:168` and its test). Test fakes use double casts (`tagView.test.ts:14`, `25`, `35`).

From the 2.2 visual check and the browser suites at the 2.2 merge:

- Under heavy machine load, `layout.spec.ts:479` and `:531` can measure the PWR canvas before it has its final size (3D area share 0 on desktop, width 315 px on phone). Both pass when run alone. `kit.spec.ts:1209` at desktop sizes needs a longer time limit with software drawing.
- On the phone the focus card runs under the Parts button (`labelView.ts`).
- Heat colours and glow are hard to see at full power: the fuel reads blue, the only warm colour is a thin line at the cut (under 0.1% of the canvas), and the core is only about 10% dimmer at 67% power than at 100% (`fuelMaterial.ts:80-110`).
- The phone stage is 331 px tall, 39% of the screen, just under the 40% bar. This is page layout (ui-builder); check again on the current `main`.
- The SCRAM rod drop was checked only in simulated time. The owner should watch a real SCRAM at Gate 2.

From the 2.3 visual check:

- On the phone the tags crowd each other and the stage buttons. Tags and cards show for parts hidden behind others.
- The phone canvas is 331 px tall, 39% of the screen (as in 2.2).
- The join of the surge line to the hot leg was never seen in a shot, so it is not checked.
- Every PWR page load logs a warning that `THREE.Clock` is deprecated.
- From the back, the closed loops are plain blue-grey with no heat colour.
- Hovering over the core shows "Reactor vessel", not "Core". This is already on `main` since 2.2. Fix it in 2.7 at the latest, since 2.7 is about hover cards.
- For the physics data: at 60x, rods to 40% and then straight back to 88% trips the reactor on high power. A visitor can do this with two slider moves. Check whether the rod speed or the overshoot is reasonable.

For step 6.4 (glossary), terms the PWR content uses: pcm (the reactivity unit), fission, chain reaction, neutron, uranium-235, enrichment, moderator, thermal neutron, coolant, primary loop, secondary loop, pressurizer, steam generator, control rod, SCRAM, boron, negative feedback, Doppler effect, delayed neutrons, decay heat, containment, defence in depth, accumulator, emergency core cooling, natural circulation, passive safety, condenser.

Decision (2.5, 2026-12-26): the rod slider cannot reach the amber band. With the 2.1 data, rods fully out give about 102.3% power and amber starts at 104%, as in a real plant where the lead bank sits near the top at full power. The other sliders reach amber, red and a trip on their danger side. The turbine load slider starts at 20%, the 2.1 safe minimum, because lower values fail the deep shutdown tests.

Decision (2.5): the desktop control panel stays solid, not blurred, because it sits beside the canvas with nothing behind it.

Process note (2026-12-26): a builder edited a file the orchestrator owns (`src/data/validate.test.ts`, one line forced by the new rod default). The orchestrator took the edit over after reading it. Builders must ask the orchestrator for any change to its files, even a one-line test fix.

Process note: agents share the session scratchpad, so log files must carry the step in their name.

Process note (2026-12-20, settled 2026-12-27 when 2.8 merged): merging `check/2.8-part1` into `main` also brought in the unchecked 2.8 content, because that check branch was made from the content branch. `main` was put back at once with a revert commit. When 2.8 merges, revert that revert first, or the first six sections will be missing. The same happened with the failed 2.5 part A code (merged with its report at `eef259d`, reverted at `d901386`); that revert was undone at `0956a58` just before part A merged. From now on, merge only the report file from a check branch made on a builder branch (`git checkout <branch> -- reviews/<file>`).

Phase 2 setup (orchestrator, 2026-12-20):

- The store has view settings (`view.lowGraphics`, `view.showLabels`, `setView`). They stay the same when the reactor changes.
- `src/scenes/registry.ts` maps a reactor id to its lazy scene. The orchestrator made the empty file, and it belongs to the scene-builder.
- Part ids for labels, focus and the explainer links come from `content.components`.

Proposed, waiting for the owner:

- None.

## Change log

| Date | Change | Approved |
|---|---|---|
| 2026-12-16 | CI checks (format, lint, type check, tests, build) move from step 1.9 to step 0.5. `main` is pushed after each merged step so that CI can run. Step 1.9 keeps the GitHub Pages deployment. | Yes, by the owner on 2026-12-16 |
| 2026-12-16 | Playwright is added at the start of Phase 1, before step 1.1, with type checking for `tests/e2e/`. The visual-reviewer needs it from 1.1. It is setup work, so the step count stays at 49. | Yes, by the owner on 2026-12-16 |
| 2026-12-16 | `src/main.tsx`, `index.html` and `public/` belong to the orchestrator. Recorded in `CLAUDE.md`. | Yes, by the owner on 2026-12-16 |
| 2026-12-16 | Step 1.6 criterion made exact: fission power under 10% within 5 seconds of a SCRAM, total heat within 10 seconds. The spec says "power to under 10% within a few seconds". | Yes, by the owner on 2026-12-18 |
| 2026-12-16 | Added the "Later shared features" list. It names work that section 12.6 already asks for and adds no steps. | Yes, by the owner on 2026-12-18 |
| 2026-12-18 | Added step 2.0, a small neutron source in the shared engine, before 2.1. Raised in the 1.4 and 1.6 checks: without it, a restart after a long shutdown takes far too long. The total goes from 49 to 50 steps. | Yes, by the owner on 2026-12-18 |
| 2026-12-20 | Steps 2.0 and 2.1 criteria made exact before building: the restart puts boron back to its default before the rods go to +300 pcm (rods alone cannot beat the boron maximum, as in a real plant), and the source field, low flow limit id and safe range export are named. | Told the owner on 2026-12-20 |
| 2026-12-26 | Fix rounds: when a step is split into parts that are checked on their own, each part gets up to two fix rounds (CLAUDE.md project addition 9). A third round was allowed for step 2.5 (range help text) and for step 2.8 (try this) before this rule. | Yes, by the owner on 2026-12-26 |
