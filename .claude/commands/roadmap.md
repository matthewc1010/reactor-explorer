---
description: Show where the project is on the roadmap
allowed-tools: Read, Bash(grep:*)
---

Report the project's position from `ROADMAP.md`. Do not change any files and do not start any work.

1. Read `ROADMAP.md`.
2. Count steps from the file. Do not guess and do not rely on the written total:
   - Done: `grep -cE '^- \[x\] \*\*[0-6]\.[0-9]+\*\*' ROADMAP.md`
   - Total: `grep -cE '^- \[[ x]\] \*\*[0-6]\.[0-9]+\*\*' ROADMAP.md`
3. If the counts or the current position do not match the top of the file, say so.
4. Print this block first, filled in. During Phase 0, write "Phase: 0 (Setup and planning)". Inside a reactor step, add the sub-item, for example "Step: 3.2 (PHWR), sub-item c of f (controls)". List every agent running now, or write "none".

```
ROADMAP STATUS
Phase:    <n> of 6 (<phase name>)
Step:     <lowest open step> of <last step in phase> (<step name>)
Overall:  <done> of <total> steps done (<percent>%)
Next gate: Gate <n> after step <last step in phase>
Agents:   <agent> building <step> | <agent> checking <step>
```

   At a gate (every step in the phase is ticked but the gate is not), stay on the finished phase. Write "Step: Gate <n> (waiting for go)" and do not show a step from the next phase.

5. List the current phase's ticked steps, then its remaining steps.
6. Name the next gate and what it needs.
7. End with this block:

```
DONE THIS MESSAGE: <step numbers, or "none">
CHECKS: <results since the last message, or "none">
NEXT: <next step number and name>
BLOCKERS: <anything stopping progress, or "none">
```
