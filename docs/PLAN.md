# Reactor Explorer: project plan and Phase 0 detail

## Context

We are building **Reactor Explorer**, a public portfolio website with 13 interactive nuclear reactor pages. Each has a live 3D cutaway, a real-time physics model, controls and an explainer. When this plan was written, the folder held only the spec. Phase 0 creates the project rules, the tracker, the agent team, the scaffold and the GitHub repo, then stops at Gate 0.

**Spec:** `docs/SPEC.md`. Its roadmap, gates and agent workflow override any generic skill workflow. The orchestrator does all of Phase 0 itself (spec 12.6).

**Approving this plan approves** creating the public repo `matthewc1010/reactor-explorer` and pushing to it. Nothing from Phase 1 starts until you say "go".

## Decisions already made by you

| Decision | Effect |
|---|---|
| CI checks move from 1.9 to 0.5 | Lint, format, type check, tests and build run on every push from the start. 1.9 keeps the GitHub Pages deployment. `main` is pushed after each merged step, not only at phase end. Logged in the roadmap change log. |
| Commits use your personal email | Your existing global git config is used unchanged. The address will be visible in the public history. |

## Gaps in the spec, and how I will fill them

These go in `CLAUDE.md` under "Project additions", kept apart from the copied rules.

1. **Nobody owns `src/app/`.** `ui-builder` gets it, except `src/app/routes.tsx` (the route table), which stays with the orchestrator.
2. **The store has no home.** It goes in `src/store/`, owned by the orchestrator. Types go in `src/data/types.ts`, also the orchestrator.
3. **Config files and `.github/`** belong to the orchestrator.
4. **13 reactors, but 14 models.** The floating plant is one page and one home page tile, with a switch between the KLT-40S type and the lead-cooled concept. Each variant has its own data folder and scene.
5. **New agents may not load mid-session.** If `code-reviewer` is not available right after 0.4, I start a general-purpose agent and tell it to follow `.claude/agents/code-reviewer.md`. The same applies to `gate-auditor`.

## Technical choices

- **TypeScript 6.0.3, not 7.0.2.** `typescript-eslint` 8.76 supports only versions below 6.1.
- **Version limits to respect:** React below 19.4 (React Three Fiber), three.js below 0.188 (postprocessing). Current releases (19.3.1 and 0.187.0) fit. `package-lock.json` is committed.
- **npm**, since pnpm is not installed. CI uses Node 24.
- **IBM Plex Sans and IBM Plex Mono** for text and readouts, installed from npm (`@fontsource`, open font licence), so no outside font service is used.
- **`HashRouter`**, so deep links work on GitHub Pages without a 404 workaround (built in 1.1).
- **Kinetics (1.4):** a second-order exponential method with the six precursor equations eliminated, leaving one equation per step, on a fixed step of 0.005 s. The first plan was backward Euler, but it gets the speed of a prompt critical rise wrong by about 5%. The step shrinks by itself above prompt critical (the RBMK lesson).
- **Web Worker: not used** (decided in 1.7 by measurement). At 60x the loop runs 200 fixed steps per frame. Stepping costs 0.22 ms a frame on average in Node (p99 0.55 ms) and 0.25 to 0.70 ms in Chromium (p99 1.5 ms). The whole animation frame callback on the PWR page at 60x averages 1.2 ms (p95 2.8 ms) of the 16.7 ms frame. A Worker would add copying snapshots between threads and a delay between a slider and the engine, for no gain. Revisit if `stats.frameCostMs` in the store goes above about 4 ms per frame at 60x for a later reactor.

## Whole project outline

| Phase | Steps | Result | Main risk |
|---|---|---|---|
| 0 Setup | 6 | Rules, tracker, agents, scaffold, repo | Rules copied inexactly |
| 1 Foundation | 9 | Engine, design system, 3D kit, live placeholder | Data types wrong, since everything depends on them |
| 2 PWR | 10 | Neutron source (2.0), then the reference page | Visual quality. Your Gate 2 feedback matters most |
| 3 Today's fleet | 5 | BWR, PHWR, AGR, RBMK | BWR void model, RBMK accuracy |
| 4 Gen IV | 5 | SFR, LFR, MSR, HTGR | Fast reactor stiffness, MSR precursor loss |
| 5 SMR and floating | 6 | Two SMRs, heat-pipe, two floating variants | Natural circulation stability |
| 6 Polish | 9 | Home, compare, basics, glossary, README, v1.0 | Performance on phones |
| **Total** | **50** | | |

Step 2.0 (a small neutron source in the shared engine) was added on 2026-12-18 with the owner's approval, so the total went from 49 to 50. The Phase 0 checks below were written when there were 49.

## Phase 0 steps

### 0.1 Plan
- [x] Save this plan as `docs/PLAN.md`.
- [x] Rename `docs/SPEC.md.txt` to `docs/SPEC.md`, the name you used. Contents unchanged.

### 0.2 `CLAUDE.md`
- [x] Write: project summary, architecture and folder layout (spec 9), conventions, commands, "Project additions" (above).
- [x] Copy sections 11 and 12 by script from the spec, between marker comments.
- **Conventions to state:** strict TypeScript; no React or three.js imports in `src/physics/`; all text and facts live in data files; no new objects created per frame; all models procedural; plain language; no em dashes; every fact has a source or an "approximate" flag.
- **Accept when:** a `diff` of each copied section against the spec is empty.

### 0.3 `ROADMAP.md`
- [x] Write the Current position block, Overall progress, all 49 steps, the 7 gates and the change log.
- [x] Give each of the 13 reactor steps (3.1 to 3.4, 4.1 to 4.4, 5.1 to 5.5) sub-items a to f.
- [x] Write acceptance criteria for Phase 0 now. Later steps get theirs just before they start (spec 12.2).
- **Format:** steps are `- [x] **2.3** Name`. Gates are `- [x] **Gate 2**`. Criteria are plain bullets, so counting step checkboxes is exact.
- **Change log's first entry:** the CI move, with your approval and date.
- **Accept when:** `grep -cE '^- \[[ x]\] \*\*[0-6]\.[0-9]+\*\*' ROADMAP.md` gives 49, and there are 78 sub-items.

### 0.4 Agents and `/roadmap`
- [x] Create nine files in `.claude/agents/`: `physics-builder`, `scene-builder`, `ui-builder`, `content-writer`, `physics-verifier`, `visual-reviewer`, `code-reviewer`, `fact-checker`, `gate-auditor`.
- [x] Each has a name, when to use it, tools, owned paths and its rules from section 12. No agent gets the Agent tool. `fact-checker` and `content-writer` get web search.
- [x] Checker files state: report PASS or FAIL to `reviews/<step>-<agent>.md`, mark issues blocker, major or minor, never edit source.
- [x] Create `.claude/commands/roadmap.md`, which reads `ROADMAP.md`, counts steps from the file and prints the status block, this phase's ticked and remaining steps, and the next gate.
- [x] Start `code-reviewer` in the background to audit 0.2 to 0.4 against the spec. It writes `reviews/0.4-code-reviewer.md`.
- **Accept when:** ownership matches the table in 12.1 plus the additions above, and the audit passes.

### 0.5 Scaffold and CI checks
- [x] `git init -b main`.
- [x] Generate the Vite `react-ts` template in the scratchpad, then copy it in without the demo content.
- [x] Install everything in spec section 3 now, so parallel builders never need to edit `package.json`.
- [x] Configure strict TypeScript, ESLint (with React hooks rules), Prettier and Vitest. Vitest covers `src/**/*.test.{ts,tsx}` and `tests/verify/**/*.test.ts`, not `tests/e2e/`.
- [x] Scripts: `dev`, `build`, `preview`, `lint`, `format`, `format:check`, `typecheck`, `test`, and `check` (runs every check plus the build).
- [x] `src/app/App.tsx` shows only the project name. One smoke test checks that it renders.
- [x] `.github/workflows/ci.yml`: on every push and pull request, run `npm ci`, then each check and the build.
- [x] Add the MIT `LICENSE`, `.gitignore` and a short stub `README.md` (the full one is 6.8).
- [x] Commit in three parts: spec, plan and rules; agents; scaffold and CI.
- **Accept when:** `npm ci && npm run check` passes from a clean clone, and the dev server shows the page with no console errors.

### 0.6 GitHub repo
- [x] Check the staged files for secrets, then `gh repo create reactor-explorer --public --source . --push`.
- [x] Watch the CI run with `gh run watch --exit-status`.
- [x] Fix any audit findings (two rounds at most), push, and confirm CI is green again.
- [x] Tick 0.1 to 0.6 in `ROADMAP.md`. No step is ticked before CI exists and passes.
- **Accept when:** the repo is public, `main` is pushed and CI is green.

### Gate 0
- [x] Start a fresh `gate-auditor` on the whole phase. It writes `reviews/gate-0-gate-auditor.md`.
- [ ] Send the phase report with `docs/PLAN.md`, `CLAUDE.md`, `ROADMAP.md`, the repo link and check results. Then stop and wait for "go".

## Verification

| What | How |
|---|---|
| Rules are word for word | `diff` of sections 11 and 12 against the spec is empty |
| Roadmap is complete | 49 steps, 7 gates, 78 sub-items, counted by `grep` |
| No em dashes | `grep -rn` for the character finds nothing in docs or source |
| Scaffold works | Fresh clone, then `npm ci && npm run check` |
| Page loads | Headless Chromium (already installed) opens it with no console errors |
| CI works | `gh run watch --exit-status` succeeds on the latest `main` commit |
| Independent view | `code-reviewer` and `gate-auditor` reports both say PASS |
