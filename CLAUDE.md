# Reactor Explorer

An interactive website that shows how different types of nuclear reactor work. Each reactor has a live 3D cutaway, controls driven by a real-time physics model, and an explainer. It is a public portfolio project hosted on GitHub Pages.

- **Spec:** `docs/SPEC.md`. Read the sections that matter for your task before you start.
- **Tracker:** `ROADMAP.md`. Read it first in every session and resume from the current position.
- **Plan:** `docs/PLAN.md`. Technical choices and the reasons for them.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install exact dependency versions. Run this in every new worktree. |
| `npm run dev` | Start the dev server |
| `npm run check` | Run every check below, plus the build. Must pass before any hand over. |
| `npm run lint` | ESLint, no warnings allowed |
| `npm run format` | Format with Prettier |
| `npm run format:check` | Check formatting |
| `npm run typecheck` | TypeScript in strict mode |
| `npm test` | Vitest, run once |
| `npm run test:e2e` | Playwright against the production build. Set `E2E_PORT` when worktrees run at the same time, or `E2E_URL` to test a running site. |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build |

## Architecture

Data flows one way: reactor data files feed the physics engine, the engine writes simulation state to the Zustand store, and the UI and the 3D scenes read from the store. Controls write target values to the store, which the engine reads on its next step.

```
src/
  app/            routes, layout, top bar, selector
  scenes/         one folder per reactor with its 3D scene
  scenes/shared/  shared 3D parts (pipes, pumps, turbine, flow particles, rods, labels, shaders)
  physics/        engine, integrators, feedback models, tests
  store/          Zustand store (slider values, simulation state)
  data/types.ts   reactor data types
  data/reactors/  one folder per reactor (physics.ts, controls.ts, content.ts, index.ts)
  ui/             control panel, sliders, readouts, charts, explainer components
  pages/          home, reactor page, compare, basics, glossary
tests/
  verify/         independent tests written by the physics-verifier agent
  e2e/            Playwright scripts written by the visual-reviewer agent
reviews/          check reports from checker agents, one file per check
reviews/reference/  approved PWR screenshots, the visual standard for all pages
.claude/agents/   agent definitions
```

## Conventions

**Code**
- TypeScript strict mode. No `any` and no `@ts-ignore`.
- `src/physics/` is pure TypeScript. It never imports React or three.js.
- The simulation runs on a fixed timestep, separate from the render frame rate.
- Physics values use SI units inside the engine. Put the unit in a comment or in the name when it is not obvious. Convert only for display.
- Never create new objects inside `useFrame` or other per-frame code. Reuse vectors, colours and matrices.
- Read fast-changing simulation values in scenes with `store.getState()` inside `useFrame`, not with hooks that re-render every step.
- Build all 3D models in code. Do not download models or textures. Use instanced meshes for repeated parts.
- Put unit tests next to the code as `*.test.ts`. Independent tests go in `tests/verify/`.

**Text and facts**
- All user-facing text and facts live in data files, not in components.
- Every number in a fact card has a source or an "approximate" flag.
- Use plain, simple language. Do not use em dashes anywhere in site text or docs.
- The UI states that this is an "educational model, not for engineering use".

**Git**
- Commit after each roadmap step with a clear message that names the step.
- Builders work on their own branch, named like `step/2.3-scene`.

## Project additions

These fill gaps in the copied rules below. They do not replace them.

1. **`src/app/`** belongs to `ui-builder`, except `src/app/routes.tsx` (the route table), which belongs to the orchestrator.
2. **`src/store/`** (the store) and the shared files in **`src/data/`** (`types.ts`, `units.ts`, `theme.ts`, `catalog.ts`, `validate.ts`, `reactors/index.ts` and their tests) belong to the orchestrator.
3. **Config files, `.github/`, `src/main.tsx`, `index.html` and `public/`** belong to the orchestrator.
4. **The floating plant is one page and one home page tile**, with a switch between the KLT-40S type and the lead-cooled concept. Each variant has its own data folder and scene folder.
5. **CI checks run from step 0.5.** The owner approved moving them from 1.9, which keeps the GitHub Pages deployment. Push `main` after each merged step so that CI runs.
6. **If an agent type is not available in the session**, start a general-purpose agent and tell it to read and follow the matching file in `.claude/agents/`.
7. **Version limits:** TypeScript below 6.1 (`typescript-eslint`), React below 19.4 (React Three Fiber), three.js below 0.188 (`postprocessing`).
8. **Step 2.0** (a small neutron source in the shared engine, built before 2.1) was added on 2026-12-18 with the owner's approval. The roadmap now has 50 steps, not 49.
9. **Fix rounds when a step is split into parts.** Each part that is checked on its own (for example 2.5 part A and part B, or the 2.8 sections and "try this") gets up to two fix rounds. The owner decided this on 2026-12-26.

---

The two sections below are copied word for word from `docs/SPEC.md`. Do not edit them.

<!-- BEGIN COPY: spec section 11 -->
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

<!-- END COPY: spec section 11 -->

<!-- BEGIN COPY: spec section 12 -->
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

<!-- END COPY: spec section 12 -->
