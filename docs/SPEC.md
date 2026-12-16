
## 1. What we are building

Build **Reactor Explorer**, an interactive website that shows how different types of nuclear reactor work. It is a personal portfolio project, published on GitHub and hosted on GitHub Pages.

Each reactor gets its own page. Each page has three parts:

1. **A live 3D reactor** (the hero of the page). A detailed, beautiful cutaway model that you can rotate and zoom. The core glows, coolant flows, control rods move, and everything reacts to the sliders in real time.
2. **A control panel** with sliders and buttons for the controls that matter for that reactor type, plus live readouts (power, temperatures, efficiency and so on).
3. **An explainer** that teaches how the reactor works from first principles, with key facts and figures.

The user can switch between reactors from a selector that is always visible.

Quality bar: this should look like a polished product, not a demo. The 3D reactor is the most important thing on the page.

## 2. How to work

- Start in plan mode. Read this whole prompt, then write a plan. Show me the plan before writing code.
- **The roadmap in section 10 is the single source of truth for this project.** Follow it step by step, in order. The rules in section 11 for staying on the roadmap and reporting progress are mandatory and apply to every message you send me, for the whole project.
- **Build with agents as set out in section 12.** You are the orchestrator. Builder agents create the work and separate checker agents review it at the same time, in a pipeline, so checking never waits until the end.
- Commit after each roadmap step with clear messages. Push at the end of each phase.
- Use plain, simple language in all user-facing text. Do not use em dashes anywhere in the site text or docs.
- If a fact or number is uncertain, check it with a web search if you can. If you cannot confirm it, label it "approximate" in the data and say so in the UI.

## 3. Tech stack

- **Vite + React + TypeScript** (strict mode).
- **three.js via React Three Fiber** and **@react-three/drei** for the 3D scenes.
- **@react-three/postprocessing** for bloom and subtle effects (glow of the core, Cherenkov light, hot metal).
- **Zustand** for state (slider values, simulation state).
- **React Router** with routes like `/reactor/pwr`. Use `HashRouter` or a 404 fallback so deep links work on GitHub Pages.
- **Vitest** for unit tests of the physics engine.
- ESLint and Prettier.
- Build all 3D models procedurally in code (cylinders, tubes, instanced meshes, custom shaders). Do not download third-party models or textures, so there are no licence problems.

## 4. Page layout and design

**Layout (desktop):**
- Top bar: project name, reactor selector (dropdown or a horizontal strip grouped by family), link to a comparison page and the GitHub repo.
- Centre: the 3D canvas, taking most of the screen.
- Right side: control panel (sliders, buttons, live readouts, small trend charts).
- Below the fold, or as a slide-up drawer: the explainer and facts.
- On mobile: canvas on top, controls in a bottom sheet, explainer below.

**Look and feel:**
- Dark, calm "control room at night" style. Deep navy or charcoal background, thin lines, glassy panels with slight blur.
- Each coolant has its own colour language, used both in 3D and in the UI accents:
  - Light water: Cherenkov blue glow in the core.
  - Heavy water: a cooler, deeper blue.
  - CO2 and helium: pale, almost white gas flow particles.
  - Sodium: warm amber.
  - Lead: dull silver-grey with a heat shimmer.
  - Molten salt: green-gold glow.
- Temperature shown with a heat colour scale on parts (fuel, coolant pipes, vessel).
- Readouts in a monospace font. Headings in a clean modern sans.
- Smooth camera moves when switching reactors. Hover over a component to see a label and a one-line explanation. Click a component to focus the camera on it.
- Respect `prefers-reduced-motion`. Keep 60 fps on a normal laptop. Add a "low graphics" toggle that turns off bloom and lowers particle counts.

**3D detail for every reactor (as relevant):**
- Cutaway of the reactor vessel or core so the inside is visible.
- Fuel assemblies or fuel elements (use instanced meshes).
- Control rods that physically move with the slider.
- Coolant flow shown with animated particles or flowing shader along pipes. Speed tracks the flow rate. Colour tracks temperature.
- Main components for the heat path: pumps, steam generators or heat exchangers, pressurizer, turbine, generator, condenser, cooling. A simple turbine that spins faster with more steam.
- Core glow brightness tied to thermal power.
- A SCRAM animation: rods drop fast, glow fades, alarms in the UI.

## 5. The reactors

Build these 13 reactors, grouped into four families. Use generic, representative designs, not exact copies of any one company's plant.

**Today's fleet**
1. **PWR** (pressurised water reactor). The reference design; build it first and best.
2. **BWR** (boiling water reactor).
3. **PHWR / CANDU** (pressurised heavy water reactor).
4. **AGR** (advanced gas-cooled reactor, UK).
5. **RBMK** (graphite-moderated, water-cooled, Soviet design).

**Gen IV**
6. **SFR** (sodium-cooled fast reactor).
7. **LFR** (lead-cooled fast reactor).
8. **MSR** (molten salt reactor, liquid fuel).
9. **HTGR** (high-temperature gas-cooled reactor, pebble bed version).

**SMRs and microreactors**
10. **Integral PWR SMR** (whole primary circuit inside one vessel, natural circulation).
11. **Small BWR SMR** (natural circulation, passive cooling).
12. **Heat-pipe microreactor** (no pumps, heat pipes carry heat out of a solid core).

**Marine and floating**
13. **Floating nuclear power plant** (two compact PWRs on a barge, based on the KLT-40S type) and a second variant: **offshore floating lead-cooled concept** (a generic LFR on a floating platform). The floating pages show the platform, sea surface and gentle motion.

## 6. Controls for each reactor

Every page shares a few common controls: **SCRAM button**, **reset to normal operation**, **simulation speed** (pause, 1x, 10x, 60x), and **show/hide labels**.

Then each reactor gets the controls that make sense for its physics. Suggested sets:

| Reactor | Reactor-specific controls |
|---|---|
| PWR | Control rod position, boron concentration, primary coolant flow, coolant inlet temperature, turbine load demand |
| BWR | Control rods, recirculation pump flow (changes power through void fraction), feedwater temperature, turbine load |
| PHWR / CANDU | Adjuster rods, liquid zone controller level, heavy water coolant flow, online refuelling button (shows a fuelling machine swapping a bundle) |
| AGR | Control rods, CO2 circulator speed, gas inlet temperature, turbine load |
| RBMK | Control rods, coolant flow, steam void fraction display. Include a "positive void coefficient" lesson mode that shows why low flow and low rod insertion is dangerous in this design. Keep it educational and factual. |
| SFR | Control rods, primary sodium pump speed, intermediate loop flow, a "loss of flow" test showing natural circulation and negative feedback |
| LFR | Control rods, pump speed or natural circulation mode, lead inlet temperature (with a warning band near lead's freezing point) |
| MSR | Control rods, fuel salt pump speed, salt inlet temperature, a "freeze plug" demo that drains fuel salt to the dump tank |
| HTGR | Control rods, helium flow, pebble circulation rate, a "loss of cooling" demo showing passive heat removal |
| Integral PWR SMR | Control rods, feedwater flow, turbine load. Flow is natural circulation, so show how it changes with power. |
| Small BWR SMR | Control rods, feedwater temperature, isolation condenser demo |
| Heat-pipe microreactor | Control drums (rotating, not rods), number of failed heat pipes, electrical load |
| Floating plant | Each reactor's rods, turbine load, sea state (visual motion only, plus a note on how marine reactors handle motion) |

**Live readouts on every page** (show the ones that apply):
- Reactor thermal power (MWt and % of rated)
- Electrical output (MWe) and net efficiency
- Reactivity (in pcm or dollars) and reactor period
- Fuel centreline temperature, coolant inlet and outlet temperatures
- Pressure where relevant
- Margin to key limits (fuel temperature, boiling margin, coolant freezing point)
- Decay heat after a SCRAM
- Small rolling trend charts (last 60 seconds) for power and temperatures

Show a clear warning state when a limit is close or exceeded: readout turns amber then red, a status banner explains what is happening in one plain sentence. Auto-SCRAM if a hard limit is crossed.

## 7. Physics engine

"Simplified but real": the model should behave believably and teach the right lessons, but it is not a licensing-grade code. Say this clearly in the UI ("educational model, not for engineering use").

Build one shared engine in `src/physics/`, with each reactor supplying its own parameters. Keep the engine pure TypeScript with no React or three.js imports, so it can be unit tested.

**Neutronics:** point kinetics with six delayed neutron groups.
- State: neutron population (relative power) and six precursor concentrations.
- Parameters per reactor: delayed neutron fractions and decay constants (use U-235 values for thermal reactors, adjusted values for fast and MSR designs), prompt neutron generation time (much shorter for fast reactors).
- MSR: model the loss of delayed neutron precursors that decay outside the core, linked to the fuel salt pump speed.

**Reactivity sum:**
- Control rods or drums: S-shaped rod worth curve.
- Soluble boron (PWR): linear worth in pcm per ppm.
- Fuel temperature (Doppler) feedback: always negative.
- Moderator or coolant temperature feedback: sign and size per design.
- Void feedback: negative for BWR, positive for RBMK (this is the key RBMK lesson).
- Xenon: optional simple model (iodine and xenon equations). Nice to have, not required for Phase 2.

**Thermal-hydraulics:** lumped nodes.
- At least a fuel node and a coolant node per core, with heat capacities and a heat transfer coefficient.
- Coolant outlet temperature from a heat balance: power = mass flow × specific heat × temperature rise.
- Natural circulation designs: flow depends on power and the height difference between core and heat sink.
- BWR: simple void fraction model linked to power and flow.
- Heat-pipe microreactor: heat removal capacity scales with working heat pipes.

**Decay heat:** after shutdown, use a standard simple approximation (for example the Way-Wigner formula) so the user sees heat that does not stop when the chain reaction stops.

**Power conversion:**
- Electrical output = thermal power × cycle efficiency.
- Efficiency depends on outlet temperature: use a fraction of the Carnot limit with a sensible cap per cycle type (steam Rankine, supercritical CO2, or Brayton for helium). This shows why hotter Gen IV reactors can be more efficient.

**Numerics:**
- Point kinetics is stiff. Use a stable method (for example an implicit scheme, or the prompt jump approximation with small sub-steps). Run the simulation on a fixed timestep, separate from the render frame rate.
- Run the engine in a Web Worker if needed to keep the 3D smooth.
- Each reactor must start in a steady state at 100% rated power with all sliders at their default values. Write a test for this.

**Tests (Vitest), at minimum:**
- Every reactor holds steady state at default settings for 10 minutes of simulated time (power drift under 1%).
- SCRAM drops power to under 10% within a few seconds and decay heat follows the expected curve.
- Withdrawing rods raises power, and Doppler feedback stops the rise (power settles, does not run away) for all designs except the RBMK lesson case.
- Energy balance check: thermal power in equals heat removed at steady state.

## 8. Explainers and facts

Each reactor page has an explainer written from first principles, in simple language. Structure:

1. **In one sentence:** what makes this reactor different.
2. **How it works:** step by step, following the path of heat from fission to electricity. Each step links to the matching 3D component (clicking it focuses the camera).
3. **Key ideas:** the physics behind its design choices. For example: why a moderator is needed (or not, for fast reactors), why pressure stops boiling in a PWR, why lead and sodium allow low-pressure operation, why liquid fuel changes safety.
4. **Safety features:** inherent and passive safety, and known weaknesses.
5. **Strengths and challenges:** a short, balanced list.
6. **Fact card:** coolant, moderator, fuel type and enrichment, neutron spectrum, typical outlet temperature, typical pressure, typical efficiency, typical size (MWe), first operation, example plants, number operating today (where it applies).
7. **Try this:** two or three guided experiments with the sliders (for example "Lower the coolant flow and watch the outlet temperature and power").
8. **Sources:** links for the facts on the page (IAEA PRIS, World Nuclear Association, GIF, US NRC, ONR, national labs, design documents).

Store all text and facts as data, not hard-coded in components:
- `src/data/reactors/<id>/` is one folder per reactor, split so that different agents can work on it at the same time:
  - `physics.ts`: physics parameters.
  - `controls.ts`: control definitions (label, unit, min, max, default, step, help text).
  - `content.ts`: explainer, facts, sources.
  - `index.ts`: metadata, and joins the three files together.
- Every number in a fact card needs a source or an "approximate" flag.

Also include:
- A **home page** with a short intro, a grid of the 13 reactors grouped by family, each with a small animated preview.
- A **comparison page**: a table and a few charts comparing outlet temperature, pressure, efficiency, power density, neutron spectrum and size across all reactors.
- A **"Nuclear basics" page**: fission, chain reactions, delayed neutrons, moderation, feedback, decay heat. Short, visual, first principles. This is what the explainers link back to.
- A **glossary** with hover tooltips for terms used on any page.

## 9. Repo and deployment

- Repo name: `reactor-explorer` (I may rename it).
- Create the GitHub repo with the `gh` CLI as public. If `gh` is not logged in, stop and tell me what to run.
- Add a GitHub Actions workflow that runs lint, type check and tests on every push, and deploys to GitHub Pages from `main`.
- Set the Vite `base` path correctly for GitHub Pages.
- Write a good `README.md`: what it is, a screenshot or GIF, live link, how to run locally, the physics model in brief, its limits, and the sources.
- Add an MIT `LICENSE`.
- Folder layout, roughly:

```
src/
  app/            routes, layout, top bar, selector
  scenes/         one folder per reactor with its 3D scene
  scenes/shared/  shared 3D parts (pipes, pumps, turbine, flow particles, rods, labels, shaders)
  physics/        engine, integrators, feedback models, tests
  data/reactors/  one folder per reactor (physics.ts, controls.ts, content.ts, index.ts)
  ui/             control panel, sliders, readouts, charts, explainer components
  pages/          home, reactor page, compare, basics, glossary
tests/
  verify/         independent tests written by the physics-verifier agent
  e2e/            Playwright scripts written by the visual-reviewer agent
reviews/          check reports from checker agents, one file per check
reviews/reference/  approved PWR screenshots, the visual standard for all pages
.claude/agents/   agent definitions (section 12)
```

## 10. Roadmap

The project has 7 phases (Phase 0 to Phase 6). Each phase has numbered steps. Each phase ends with a **gate**: you stop, report, and wait for me to say "go" before starting the next phase.

### The reactor checklist

Every reactor step in Phases 3 to 5 is only done when all six of these are done. Track them as sub-items (a to f) in `ROADMAP.md`.

- a. Physics parameters in the data file, and its steady state test passes.
- b. 3D scene: core, rods or drums, heat path components, coolant flow, heat colours.
- c. Controls wired to the engine, with help text.
- d. Readouts, trend charts, warnings and SCRAM working.
- e. Explainer, fact card, "try this" experiments and sources.
- f. Review: check it in the browser at desktop and phone sizes, check fps, take a screenshot.

### Phase 0: Setup and planning

- 0.1 Read this whole prompt and write the plan.
- 0.2 Create `CLAUDE.md` with the architecture, conventions, commands, the full roadmap rules from section 11 and the agent workflow from section 12 (both copied in, word for word).
- 0.3 Create `ROADMAP.md` from this section (format in section 11).
- 0.4 Create the agent definitions in `.claude/agents/` (section 12.1) and a `/roadmap` custom slash command in `.claude/commands/roadmap.md` that reads `ROADMAP.md` and prints the status block.
- 0.5 Scaffold Vite + React + TypeScript, ESLint, Prettier, Vitest. First commit.
- 0.6 Create the public GitHub repo with `gh` and push.
- **Gate 0:** show me the plan, `CLAUDE.md` and `ROADMAP.md`. Wait for "go".

### Phase 1: Foundation

- 1.1 Routing, layout shell, top bar and reactor selector (with placeholder entries).
- 1.2 Design system: colours, type, glass panels, slider, readout and chart components.
- 1.3 Reactor data schema (TypeScript types) and a stub PWR data file.
- 1.4 Physics: point kinetics with six delayed groups and a stable integrator, with tests.
- 1.5 Physics: reactivity and feedback models (rods, boron, Doppler, moderator, void), with tests.
- 1.6 Physics: lumped thermal model, decay heat and power conversion, with tests.
- 1.7 Simulation loop on a fixed timestep (Web Worker if needed), wired to the Zustand store.
- 1.8 Shared 3D kit: vessel cutaway, pipes with flow, pump, turbine, rods, labels, camera controls, bloom, low graphics toggle.
- 1.9 CI workflow and GitHub Pages deployment, with a placeholder page live.
- **Gate 1:** live link, test results, short demo of the shared 3D parts. Wait for "go".

### Phase 2: PWR, the reference page

- 2.1 PWR physics parameters; steady state test passes.
- 2.2 3D: vessel, core, fuel assemblies, control rods.
- 2.3 3D: primary loop with pumps, steam generators, pressurizer and coolant flow.
- 2.4 3D: secondary side with turbine, generator, condenser.
- 2.5 Control panel wired to the engine.
- 2.6 Readouts, trend charts, warnings, auto-SCRAM and the SCRAM animation.
- 2.7 Hover labels and click to focus.
- 2.8 Explainer, fact card, "try this" experiments, sources.
- 2.9 Review: desktop and phone, fps check, screenshots.
- **Gate 2 (major):** live link and screenshots. This page sets the standard for all others, so wait for my feedback and "go".

### Phase 3: Rest of today's fleet

- 3.1 BWR (reactor checklist a to f).
- 3.2 PHWR / CANDU, including the online refuelling animation (a to f).
- 3.3 AGR (a to f).
- 3.4 RBMK, including the positive void coefficient lesson mode (a to f).
- 3.5 Phase review: consistency check against the PWR page.
- **Gate 3:** live link and screenshots. Wait for "go".

### Phase 4: Gen IV

- 4.1 SFR, including the loss of flow test (a to f).
- 4.2 LFR, including the lead freezing warning band (a to f).
- 4.3 MSR, including precursor loss and the freeze plug demo (a to f).
- 4.4 HTGR pebble bed, including the loss of cooling demo (a to f).
- 4.5 Phase review.
- **Gate 4:** live link and screenshots. Wait for "go".

### Phase 5: SMRs, microreactor and floating

- 5.1 Integral PWR SMR with natural circulation (a to f).
- 5.2 Small BWR SMR with the isolation condenser demo (a to f).
- 5.3 Heat-pipe microreactor with control drums and heat pipe failures (a to f).
- 5.4 Floating plant, KLT-40S type: barge, two reactors, sea motion (a to f).
- 5.5 Floating plant, offshore lead-cooled concept variant (a to f).
- 5.6 Phase review.
- **Gate 5:** live link and screenshots. Wait for "go".

### Phase 6: Site pages and polish

- 6.1 Home page with reactor grid and animated previews.
- 6.2 Comparison page with table and charts.
- 6.3 Nuclear basics page.
- 6.4 Glossary and hover tooltips across all pages.
- 6.5 Performance pass across all 13 reactors.
- 6.6 Accessibility pass: keyboard sliders, screen reader labels, contrast, reduced motion.
- 6.7 Mobile layout pass.
- 6.8 README with screenshots or GIF, live link, model limits and sources.
- 6.9 Final check against the definition of done (section 13), then tag release `v1.0`.
- **Gate 6:** final report. Project complete.

## 11. Staying on the roadmap (mandatory rules)

These rules apply to every message you send me, from the first to the last. Copy them word for word into `CLAUDE.md` so they survive new sessions and context compaction.

### ROADMAP.md is the tracker

- Keep `ROADMAP.md` in the repo root. It lists every phase and step from section 10 as checkboxes, with sub-items a to f for each reactor step.
- At the top of `ROADMAP.md`, keep a **Current position** block (phase, step, sub-item) and an **Overall progress** count (steps done out of total, and a percentage). Count steps from the file itself, do not guess.
- Under each step, list its acceptance criteria and its checks (which checker agent, PASS or FAIL, link to the report in `reviews/`).
- Tick a step only when it is fully done, every check on it has passed, and it is merged to `main` with CI green. Update `ROADMAP.md` in the same commit as the merge. Only the orchestrator edits `ROADMAP.md`.
- At the bottom, keep a **Change log** that records every change to the roadmap: date, what changed, and that I approved it.
- At the start of every session, read `ROADMAP.md` first and resume from the current position.

### Every message starts with a status block

Begin every message to me with this block, filled in from `ROADMAP.md`:

```
ROADMAP STATUS
Phase:    2 of 6 (PWR reference page)
Step:     2.3 of 2.9 (3D primary loop)
Overall:  17 of 49 steps done (35%)
Next gate: Gate 2 after step 2.9
Agents:   scene-builder building 2.3 | ui-builder building 2.5
          visual-reviewer checking 2.2 | fact-checker checking 2.8 (part 1)
```

Because agents work in parallel, more than one step can be open at once. Show the lowest open step on the "Step" line and list every active agent on the "Agents" line. If no agents are running, write "Agents: none".

During Phase 0, show "Phase: 0 (Setup and planning)". Show sub-items when inside a reactor step, for example "Step: 3.2 (PHWR), sub-item c of f (controls)".

### Every message ends with a next-step block

End every message to me with:

```
DONE THIS MESSAGE: what was finished (step numbers)
CHECKS: results since the last message, e.g. "2.2 visual PASS, 2.5 code FAIL (2 major, fix round 1 of 2)"
NEXT: the next step number and name
BLOCKERS: anything stopping progress, or "none"
```

### No drift

- Work only on the steps that are open under the phase plan in section 12.6. Steps may run in parallel only where section 12.6 says so. Otherwise do not start a later step early, skip a step, or change the order without asking me.
- If I ask for something that is not on the roadmap, do not just do it. Tell me it is off the roadmap, suggest where it fits (a new step number), and ask me to approve. Once approved, add it to `ROADMAP.md`, log it in the change log, then do it.
- If you find a problem that needs new work (a bug, a missing feature, a design issue), add it as a proposed step and tell me. Do not quietly expand the scope.
- If a step turns out much bigger than expected, tell me and propose splitting it into smaller numbered steps.

### Gates

- At each gate, stop and send a **phase report**: what was built, live link, screenshots, test results, any known issues, and what the next phase covers.
- Do not start the next phase until I reply "go".

### Use the task list

- Inside a phase, use Claude Code's to-do list for the current phase's steps so progress is visible while you work. Keep it in sync with `ROADMAP.md`.

### If I ask "where are we?"

- Answer with the status block, a list of ticked and remaining steps for the current phase, and the next gate. The `/roadmap` command should do the same.

## 12. Agents: building and checking at the same time

You, the main Claude Code session, are the **orchestrator**. You plan each step, start the agents, merge their work, keep `ROADMAP.md` up to date and talk to me. Subagents cannot start other subagents, so you start every agent. Copy this whole section into `CLAUDE.md` with the roadmap rules.

### 12.1 The agent team

Create one file per agent in `.claude/agents/` during step 0.4. Each file gives the agent's name, a clear description of when to use it, the tools it may use, the paths it owns and its rules from this section.

**Builders** (create work, may edit only the paths they own):

| Agent | What it builds | Paths it owns |
|---|---|---|
| `physics-builder` | Engine, integrators, feedback models, reactor physics parameters | `src/physics/`, `src/data/reactors/*/physics.ts` |
| `scene-builder` | Shared 3D kit and every reactor's 3D scene | `src/scenes/` |
| `ui-builder` | Layout, controls, readouts, charts, warnings, pages | `src/ui/`, `src/pages/`, `src/data/reactors/*/controls.ts` |
| `content-writer` | Explainers, fact cards, sources, glossary, basics page text, README | `src/data/reactors/*/content.ts`, `src/data/glossary.ts`, `src/data/basics.ts`, `README.md` |

**Checkers** (review work; never edit source code; may run commands; write only their reports and their own test files):

| Agent | What it checks | Paths it owns |
|---|---|---|
| `physics-verifier` | Writes its own tests from section 7 and the acceptance criteria, before reading the implementation. Runs all tests. Checks units, energy balance, stability, and that each slider moves outputs in the right direction. Runs the full regression suite whenever the shared engine changes. | `tests/verify/`, `reviews/` |
| `visual-reviewer` | Runs the built site in headless Chromium with Playwright. Takes screenshots at desktop and phone sizes. Checks against section 4, the reactor's spec and the PWR reference shots. Checks the render budget. Tests every control and the SCRAM. | `tests/e2e/`, `reviews/` |
| `code-reviewer` | Reads diffs. Checks types, lint, the conventions in `CLAUDE.md`, file ownership, duplication that belongs in a shared module, and performance problems (for example new objects created every frame). | `reviews/` |
| `fact-checker` | Checks every number and claim in content against sources with web search. Checks every fact has a source or an "approximate" flag, the language is simple, and there are no em dashes. | `reviews/` |
| `gate-auditor` | Started fresh at each gate. Checks the whole phase against the roadmap, the acceptance criteria and the definition of done. Forms its own view before it reads any earlier reports. | `reviews/` |

**Shared files only the orchestrator edits:** `ROADMAP.md`, `CLAUDE.md`, `package.json`, the route table, the Zustand store shape, the reactor data types, and each reactor's `index.ts`. A builder that needs a change to one of these asks the orchestrator.

### 12.2 How every step runs

1. **Criteria first.** Before a step starts, the orchestrator writes 3 to 8 testable acceptance criteria for it in `ROADMAP.md`.
2. **Build and prepare checks together.** The orchestrator starts the builder and, at the same moment, starts the matching checker on its prep work. The physics-verifier writes its tests from the criteria. The visual-reviewer writes the Playwright script and lists the shots it will take. The fact-checker gathers sources for the topic. Checking starts when building starts.
3. **Hand over.** The builder finishes, commits on its own branch and reports what it did.
4. **Check.** The checker runs against that commit and writes `reviews/<step>-<agent>.md` with PASS or FAIL and a list of issues marked blocker, major or minor.
5. **Pipeline.** While step N is being checked, the builder starts its next step. Builders never sit idle waiting for a review.
6. **Fix.** On FAIL, the orchestrator sends the blocker and major issues back to the builder as a fix task, which goes ahead of new work. Minor issues go on a list for the phase review step. Maximum two fix rounds per step; after that, stop and ask me.
7. **Merge.** On PASS, the orchestrator merges the branch to `main`, CI runs the full tests and build, then the orchestrator ticks the step in `ROADMAP.md`.

### 12.3 Keeping checks independent

- The agent that built something never checks it.
- A checker gets the spec sections, the acceptance criteria and the diff. It does not get the builder's notes or reasoning.
- A checker never fixes code. It reports, and the builder fixes.
- The physics-verifier writes its tests before it reads the implementation, so the tests check the spec and not the code's own idea of itself.

### 12.4 Working in parallel without conflicts

- Builders running at the same time each work in their own git worktree on their own branch, named like `step/2.3-scene`. Use the Agent tool's worktree isolation if it is available, otherwise create worktrees with `git worktree add`.
- Two agents never own the same file at the same time. The ownership tables in 12.1 are the rule.
- Merge one branch at a time. After each merge, rebase the other open branches onto `main`.
- Run at most 4 builders and 4 checkers at once. If merges start to conflict, reduce this and tell me.
- Start agents in the background so you can keep coordinating and reporting to me while they work.

### 12.5 Limits of headless checks

Headless Chromium can draw WebGL with a software renderer (SwiftShader), which is enough for screenshots. Its frame rate tells you nothing about real performance. So the visual-reviewer checks a **render budget** instead: draw calls and triangle counts from `renderer.info`, set in step 1.8. At every gate, ask me to check the real frame rate on my own machine and include that in the gate report.

### 12.6 Phase by phase plan

**Phase 0: Setup and planning**
- The orchestrator does 0.1 to 0.6 itself, because the agents do not exist until 0.4.
- Concurrent check: as soon as 0.4 is done, start the `code-reviewer` to audit `CLAUDE.md`, `ROADMAP.md` and the agent files against this prompt (rules copied word for word, all 49 steps present, ownership tables correct). It runs while the orchestrator does 0.5 and 0.6.
- Gate 0: `gate-auditor`.

**Phase 1: Foundation**
- First, the orchestrator does 1.3 (data types) alone, because everything depends on it. The `code-reviewer` checks it.
- Then three tracks run in parallel:
  - **Track A (UI):** `ui-builder` does 1.1 then 1.2. The `code-reviewer` and `visual-reviewer` check each step while the builder moves to the next.
  - **Track B (physics):** `physics-builder` does 1.4, then 1.5, then 1.6. At the same time, the `physics-verifier` writes tests for all three from section 7, then runs each set as each step lands.
  - **Track C (3D kit):** `scene-builder` does 1.8, adding each shared part to a dev page at `/dev/kit`. The `visual-reviewer` checks each part as it is added and sets the render budget.
  - **Orchestrator:** does 1.9 (CI and Pages) while the tracks run.
- When Tracks A and B have passed, the orchestrator and `ui-builder` do 1.7 (simulation loop and store wiring). The `physics-verifier` and `code-reviewer` check it.
- Gate 1: `gate-auditor`.

**Phase 2: PWR reference page**
- 2.1: `physics-builder` sets the PWR parameters. At the same time the `physics-verifier` writes the PWR steady state, SCRAM and slider direction tests.
- 2.2, 2.3, 2.4: `scene-builder` builds these in order, since they share one scene. The `visual-reviewer` checks each one while the next is being built.
- 2.5, 2.6: `ui-builder` builds these in parallel with the scene work (different files). The `code-reviewer` checks each one. The `physics-verifier` checks that each control moves the engine outputs the right way.
- 2.8: `content-writer` starts at the beginning of the phase and writes section by section. The `fact-checker` checks each section as it lands.
- 2.7: `scene-builder` and `ui-builder` together, once 2.4 and 2.6 are merged.
- 2.9: the `visual-reviewer` (desktop and phone, every control, SCRAM) and `code-reviewer` (whole PWR codebase) do full passes at the same time. Then the `gate-auditor`.
- Gate 2: once I approve, save the PWR screenshots to `reviews/reference/`. They are the visual standard for every later page.

**Phases 3, 4 and 5: the reactor pipeline**

Each reactor's checklist items are split across the builders, who all start on that reactor together:

| Item | Builder | Checker, running as each item lands |
|---|---|---|
| a. Physics | `physics-builder` | `physics-verifier` (tests written in parallel from the spec) |
| b. 3D scene | `scene-builder` | `visual-reviewer` (against the PWR reference) |
| c, d. Controls, readouts, warnings | `ui-builder` | `code-reviewer`, plus `physics-verifier` for slider direction |
| e. Content | `content-writer` | `fact-checker` |
| f. Review | none | `visual-reviewer` and `code-reviewer` full pass, once a to e pass |

- **Pipeline across reactors:** each builder works through the phase's reactors in order. When a builder finishes its part of reactor 1, it moves straight to reactor 2, while its checker reviews reactor 1. Fix tasks for reactor 1 go ahead of new work on reactor 2.
- **Shared changes come first:** if a reactor needs new shared engine features (BWR void model, MSR precursor loss, natural circulation, heat pipes, control drums) or new shared 3D parts (ocean, floating platform), the owning builder builds them as a separate task before that reactor's work. The `physics-verifier` then runs the full regression suite for every existing reactor before the merge.
- **Order:**
  - Phase 3: BWR, PHWR, AGR, RBMK.
  - Phase 4: SFR, LFR, MSR, HTGR.
  - Phase 5: integral PWR SMR, small BWR SMR, heat-pipe microreactor, then the two floating variants, which share the ocean and platform parts.
- **Extra checks:**
  - RBMK void coefficient lesson: both the `physics-verifier` and the `fact-checker` check that it is accurate and stated factually.
  - MSR freeze plug, SFR loss of flow, HTGR loss of cooling and the small BWR isolation condenser: the `physics-verifier` writes a test for each demo.
- **Phase review steps (3.5, 4.5, 5.6):** the `visual-reviewer` compares all the reactor pages side by side against the reference. The `code-reviewer` looks for repeated code to move into the shared kit. The builders fix the minor issues saved from the phase.
- Each gate: `gate-auditor`.

**Phase 6: Site pages and polish**
- Building, in parallel: `ui-builder` does 6.1 and 6.2. `scene-builder` makes the home page previews for 6.1. `content-writer` writes the text for 6.3 and 6.4, then `ui-builder` builds those pages. The `fact-checker` and `visual-reviewer` check each piece as it lands.
- Audits, in parallel: for 6.5 to 6.7 the checkers run as auditors at the same time. The `visual-reviewer` checks the render budget for all 13 reactors and the phone layouts. The `code-reviewer` runs an accessibility audit with axe-core in Playwright plus a keyboard-only test. Each audit produces an issue list, and the builders fix issues in parallel, by file ownership.
- 6.8: `content-writer` writes the README. The `fact-checker` checks it, and the `visual-reviewer` supplies the screenshots.
- 6.9: the `gate-auditor` does a full audit against the definition of done. Then the orchestrator tags `v1.0`.

## 13. Definition of done

- All 13 reactor pages work, each with a live 3D model, relevant controls, readouts and an explainer.
- Every reactor holds steady state and passes the physics tests.
- Site is live on GitHub Pages, CI is green, README is complete.
- Runs smoothly on a normal laptop and is usable on a phone.
- No facts without a source or an "approximate" flag.
- No em dashes in any text.
- Looks cool, not like AI slop