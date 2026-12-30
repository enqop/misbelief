---
name: new-lab
description: Turns a vulnerability, an incident or a piece of research into a new lab, breach or drill for this repository. Use when a new CVE or postmortem appears, or when someone wants to contribute content.
---

# New lab

Something happened in the world, and a person should be able to feel it in fifteen minutes.

## First, what was believed?

Read primary sources: the postmortem, the advisory, the patch. The patch tells you most. Write one sentence that the authors believed and that was false, and find it in `src/content/beliefs.ts`. A tenth belief is possible, but it has to earn its place with three incidents that fit nowhere else.

Then choose the form:

- A **lab** when someone can break it and repair it in under 40 lines of code.
- A **breach** when the interesting part is the chain, and which control would have cut it. Each event needs a source. Include at least one popular control that would have changed nothing.
- A **drill** when it is one line. Write its twin too: code that looks the same and is fine.

## What makes a lab good

`src/engine/types.ts` is the contract, and `src/labs/preview.ts` and `src/labs/withdraw.ts` are good ones to read. Beyond the contract:

- The system is small and *real*. It parses, copies, encrypts or schedules. It never looks for a known attack string to decide that the attacker won.
- The first code is what a decent engineer would write on a busy day.
- The steps show the moment when the belief breaks, with the attacker's own bytes in it.
- At least one hidden attack gets past the obvious filter, and at least one honest user is hurt by a repair that is too strict.
- `traps` are repairs that people really ship.
- Nothing in it works against a real system. Names end in `.example`, and addresses come from the ranges for documentation.

## Prove it

Add it to the list of its kind and run `npm run check`. Every lab gets the same tests by being in the list. Then attack your own grader: write three repairs that are wrong, and see that each one fails; write one that is right and unlike your solution, and see that it passes. Look at it in a browser, on a phone too.

Tell the user what you simplified. If the lab leaves something out that matters in the real case, it has to say so in its text.
