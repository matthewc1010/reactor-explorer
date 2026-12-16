# Roadmap

The single source of truth for this project. Only the orchestrator edits this file. The rules are in `CLAUDE.md`.

## Current position

- **Phase:** 0 (Setup and planning)
- **Step:** Gate 0 (waiting for go)
- **Sub-item:** none
- **Next gate:** Gate 0, reached

## Overall progress

**6 of 49 steps done (12%)**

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

- [ ] **Gate 0** Show me the plan, `CLAUDE.md` and `ROADMAP.md`. Wait for "go".
  - Checks: gate-auditor: PASS ([report](reviews/gate-0-gate-auditor.md))

## Phase 1: Foundation

Setup before 1.1 (approved, see the change log): the orchestrator adds Playwright and type checking for `tests/e2e/`. Not started.

- [ ] **1.1** Routing, layout shell, top bar and reactor selector (with placeholder entries).
  - Criteria: to be written before the step starts
  - Checks: code-reviewer, visual-reviewer: not started
- [ ] **1.2** Design system: colours, type, glass panels, slider, readout and chart components.
  - Criteria: to be written before the step starts
  - Checks: code-reviewer, visual-reviewer: not started
- [ ] **1.3** Reactor data schema (TypeScript types) and a stub PWR data file.
  - Criteria: to be written before the step starts
  - Checks: code-reviewer: not started
- [ ] **1.4** Physics: point kinetics with six delayed groups and a stable integrator, with tests.
  - Criteria: to be written before the step starts
  - Checks: physics-verifier: not started
- [ ] **1.5** Physics: reactivity and feedback models (rods, boron, Doppler, moderator, void), with tests.
  - Criteria: to be written before the step starts
  - Checks: physics-verifier: not started
- [ ] **1.6** Physics: lumped thermal model, decay heat and power conversion, with tests.
  - Criteria: to be written before the step starts
  - Checks: physics-verifier: not started
- [ ] **1.7** Simulation loop on a fixed timestep (Web Worker if needed), wired to the Zustand store.
  - Criteria: to be written before the step starts
  - Checks: physics-verifier, code-reviewer: not started
- [ ] **1.8** Shared 3D kit: vessel cutaway, pipes with flow, pump, turbine, rods, labels, camera controls, bloom, low graphics toggle.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer: not started
- [ ] **1.9** CI workflow and GitHub Pages deployment, with a placeholder page live.
  - Criteria: to be written before the step starts
  - Checks: gate-auditor: not started

- [ ] **Gate 1** Live link, test results, short demo of the shared 3D parts. Wait for "go".
  - Checks: gate-auditor: not started

## Phase 2: PWR, the reference page

- [ ] **2.1** PWR physics parameters; steady state test passes.
  - Criteria: to be written before the step starts
  - Checks: physics-verifier: not started
- [ ] **2.2** 3D: vessel, core, fuel assemblies, control rods.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer: not started
- [ ] **2.3** 3D: primary loop with pumps, steam generators, pressurizer and coolant flow.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer: not started
- [ ] **2.4** 3D: secondary side with turbine, generator, condenser.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer: not started
- [ ] **2.5** Control panel wired to the engine.
  - Criteria: to be written before the step starts
  - Checks: code-reviewer, physics-verifier (slider direction): not started
- [ ] **2.6** Readouts, trend charts, warnings, auto-SCRAM and the SCRAM animation.
  - Criteria: to be written before the step starts
  - Checks: code-reviewer, physics-verifier (slider direction): not started
- [ ] **2.7** Hover labels and click to focus.
  - Criteria: to be written before the step starts
  - Checks: visual-reviewer, code-reviewer: not started
- [ ] **2.8** Explainer, fact card, "try this" experiments, sources.
  - Criteria: to be written before the step starts
  - Checks: fact-checker: not started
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

## Minor issues for the phase review

None open.

## Change log

| Date | Change | Approved |
|---|---|---|
| 2026-12-16 | CI checks (format, lint, type check, tests, build) move from step 1.9 to step 0.5. `main` is pushed after each merged step so that CI can run. Step 1.9 keeps the GitHub Pages deployment. | Yes, by the owner on 2026-12-16 |
| 2026-12-16 | Playwright is added at the start of Phase 1, before step 1.1, with type checking for `tests/e2e/`. The visual-reviewer needs it from 1.1. It is setup work, so the step count stays at 49. | Yes, by the owner on 2026-12-16 |
| 2026-12-16 | `src/main.tsx`, `index.html` and `public/` belong to the orchestrator. Recorded in `CLAUDE.md`. | Yes, by the owner on 2026-12-16 |
