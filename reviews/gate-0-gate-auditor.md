# Gate 0 audit: Phase 0, steps 0.1 to 0.6

- **Agent:** gate-auditor
- **Date:** 2026-12-16
- **Commit checked:** `6b02376bed2f193485c6e576c71f48df5c806ee9`, the latest commit on `main`
- **Method:** a fresh clone from GitHub. I wrote down my own verdict before I opened `reviews/0.4-code-reviewer.md`. Test files for the probes below went into a second, throwaway copy.

## Result: PASS

| Blocker | Major | Minor |
|---|---|---|
| 0 | 0 | 7 |

Steps 0.5 and 0.6 meet all their criteria and can be ticked. The plan, `CLAUDE.md` and `ROADMAP.md` are ready to show the owner. Gate 0 itself stays open until the owner says "go".

## Acceptance criteria

### 0.1 Plan

| Criterion | Result | Evidence |
|---|---|---|
| The whole prompt has been read | Not checked | Cannot be proved from files. The plan does cover points from all parts of the spec. |
| `docs/PLAN.md` covers all seven phases and Phase 0 in detail | Met | The outline table has phases 0 to 6, with step counts that add up to 49. Steps 0.1 to 0.6 and Gate 0 each have a section. |
| The owner approved the plan before any code was written | Not checked | The orchestrator told me it was approved. The repo holds no record that I can check, and the first three commits have the same timestamp. The owner can confirm it. |

### 0.2 `CLAUDE.md`

| Criterion | Result | Evidence |
|---|---|---|
| States the architecture, conventions and commands | Met | All three sections are there. Every `npm` command listed exists in `package.json`, apart from `npm ci` and `npm test`, which are built in or standard. |
| Section 11 is word for word | Met | `diff` against `docs/SPEC.md` gave no output |
| Section 12 is word for word | Met | `diff` against `docs/SPEC.md` gave no output |
| Additions are apart from the copied text | Met | "Project additions" is at lines 69 to 79, above the copy markers |

### 0.3 `ROADMAP.md`

| Criterion | Result | Evidence |
|---|---|---|
| 49 steps and 7 gates, in order, same wording | Met | `diff` of the 49 step lines against section 10 was empty. The 7 gate lines differ only by a capital first letter. |
| 13 reactor steps with sub-items a to f | Met | 78 sub-items, 13 of each letter, with the same wording as the spec |
| Current position, Overall progress and Change log | Met | All three are there |
| Change log records the CI move | Met | Line 393, dated 2026-12-16, with approval |

### 0.4 Agents and `/roadmap`

| Criterion | Result | Evidence |
|---|---|---|
| Nine agent files | Met | 9 files. The names match section 12.1. |
| Name, when to use it, tools, owned paths and rules | Met | Read all nine in full |
| Owned paths match 12.1 plus the additions | Met | Compared by reading. The only extra is `src/app/` without `routes.tsx` for `ui-builder`, which is addition 1. |
| No agent can start other agents | Met | No `Agent` or `Task` on any `tools:` line |
| `/roadmap` reads the file, counts steps and prints the block | Met | Read the command and ran its two `grep` patterns: 4 and 49. I did not run the slash command in a session. |

### 0.5 Scaffold

| Criterion | Result | Evidence |
|---|---|---|
| `npm ci` then `npm run check` passes from a clean clone | Met | Node v24.23.0. `npm ci`: "found 0 vulnerabilities". `npm run check`: format, lint, type check, "Tests 1 passed (1)" and build all passed, exit code 0. |
| Every library in section 3 is installed | Met | `npm ls`: vite 8.4.4, react 19.3.1, typescript 6.0.3, three 0.187.0, fiber 9.8.2, drei 10.7.9, postprocessing 3.2.2, zustand 5.1.0, react-router 8.5.4, vitest 5.1.2, eslint 10.17.0, prettier 3.10.3. Each 3D, state and router library also imports without an error. |
| Strict mode is on | Met | `tsc --showConfig` shows `"strict": true` for both config files. A deliberate type error in `src/` made the type check fail. |
| The page loads with no console errors | Met | Served the production build and opened it at 1440 x 900 and 390 x 844. Title and heading are "Reactor Explorer". No console messages, no page errors, no failed requests, every response was 200. The dev server also loads with no errors. |
| CI runs every check and the build on every push | Met | `.github/workflows/ci.yml` runs on `push` and `pull_request`: `npm ci`, format check, lint, type check, tests, build |

### 0.6 GitHub repo

| Criterion | Result | Evidence |
|---|---|---|
| The public repo exists | Met | `gh repo view`: name `reactor-explorer`, visibility PUBLIC, MIT licence detected |
| `main` is pushed | Met | The local `main` and `origin/main` are both at `6b02376`, with no unpushed commits |
| CI is green on the latest `main` commit | Met | [Run 49828656243](https://github.com/matthewc1010/reactor-explorer/actions/runs/49828656243): `check` succeeded on `6b02376` |

## Other checks

- **Ticks and counts:** 4 ticked and 49 in total, and 4 of 49 is 8%. This matches the top of the file. 0.5 and 0.6 are left open on purpose, for this audit.
- **Position and links:** 0.5 is the lowest open step. The report links on 0.2 to 0.4 work.
- **Order and scope:** no Phase 1 work was started. The only code is a heading, a smoke test and the config. The CI move is the only change to the order, and it is logged.
- **Em dashes:** a search of every file outside `node_modules` found none.
- **Private details:** a search of the tracked files, without the lock file, found no keys, email addresses or local home paths. The commit email is public, which the owner chose.
- **The checks can fail:** lint rejected `any`, and rejected React and three.js imports in `src/physics/`. A failing test in `tests/verify/` failed the suite.
- **Version limits in `CLAUDE.md`:** they match the packages' own limits (React `<19.4`, three.js `< 0.188.0`, TypeScript `<6.1.0`).
- **Live site:** none yet, as expected before step 1.9.

## Issues

### Minor

1. **Playwright is not installed, but Phase 1 needs it.** `package.json:32`. The `visual-reviewer` checks 1.1 with Playwright, and only the orchestrator may edit `package.json`. Add it before 1.1 starts. axe-core is needed by 6.6.
2. **Files in `tests/e2e/` will not be type checked.** `tsconfig.app.json:27` includes only `src` and `tests/verify`. A deliberate type error in `tests/e2e/` passed `npm run typecheck`. Fix it together with issue 1.
3. **The extra checks from section 12.6 are not in `ROADMAP.md`.** Steps 3.4, 4.1, 4.3, 4.4 and 5.2 (lines 187, 210, 238, 252 and 289). These are the RBMK lesson check by two checkers, and a test for each safety demo. Add them at the latest when the criteria for those steps are written.
4. **`docs/PLAN.md` looks unfinished.** All its Phase 0 boxes are still empty, and line 5 says "The folder holds only the spec today". The owner will read this file at the gate. Tick the boxes or turn them into plain bullets, so that `ROADMAP.md` is the only tracker.
5. **The physics import rule misses one package.** `eslint.config.js:29-37` does not block `postprocessing`, which is a three.js library. Lint accepted that import in `src/physics/`.
6. **The React range is wider than the stated limit.** `package.json:26-27` has `^19.3.1`, which allows 19.4, but `CLAUDE.md:79` says below 19.4. The lock file protects `npm ci` today. `~19.3.1` would match the rule.
7. **Three sets of files have no owner.** `src/main.tsx`, `index.html` and `public/`. This is already on the minor list at `ROADMAP.md:387`, and waits for the owner.

## The earlier report

I read `reviews/0.4-code-reviewer.md` after I had my own verdict. We agree on PASS for 0.2 to 0.4. It checked commit `220f691`, so I checked the later fixes in `6b02376` myself.

| Its issue | Now |
|---|---|
| 1. Nobody sets the render budget | Fixed, `visual-reviewer.md:23` |
| 2. Phase duties missing from agent files | Fixed in all four files |
| 3. Re-check rule covers only the second round | Fixed in all five checker files |
| 4. `/roadmap` at a gate | Fixed, `roadmap.md:24` |
| 5. Current position | Fixed |
| 6. Later steps do not name a checker | Partly fixed. Every step now names one, but the extra checks are missing (issue 3 above). |
| 7. Files with no owner | Open, waiting for the owner (issue 7 above) |

The fixes caused no new problems that I could find. The earlier report did not cover the scaffold, so issues 1, 2, 5 and 6 are new. Issue 4 is new too.

## Only the owner can check

- That they approved the plan before code was written, and approved the CI move.
- Who owns `src/main.tsx`, `index.html` and `public/`. The proposal is the orchestrator.
- That they are happy with the plan, `CLAUDE.md` and `ROADMAP.md`, and reply "go".
- The real frame rate on their own machine. Section 12.5 asks for this at every gate, but there is no 3D scene to measure yet. It starts to matter at Gate 1.

## Not checked

- `/roadmap` and the agent files loading by name in a live session.
- That `docs/SPEC.md` matches the owner's original prompt. I only had the version in the repo.
