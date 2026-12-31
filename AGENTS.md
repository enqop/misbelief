# Misbelief

A place to learn security by finding out which belief was wrong. You break a small real system, repair its code, and keep what you learned.

## What has to stay true

- **The machine gives the verdict.** Repairs are run against users and attacks. No agent and no text comparison decides whether someone is right.
- **Systems are real, only small.** A lab parses, encrypts or schedules for real. If something is only simulated, the lab says so.
- **Every claim about a real breach has a source** that a reader can open.
- **About half of the drills are fine.** People have to learn what safe code looks like too.
- **Nothing leaves the computer.** No accounts, no analytics, no server.

## Where things are

| Place | What |
| --- | --- |
| `src/engine/` | Small systems and the grader. No React, so Node runs it directly |
| `src/labs/` | One file for each lab. `index.ts` has the order |
| `src/content/` | Beliefs, breaches, drills, and the feed that `npm run feed` writes |
| `src/pages/`, `src/ui/`, `src/lib/` | The site |
| `src/components/`, `scripts/livery/` | [Livery](https://github.com/enqop/livery), copied with shadcn. Update it, don't edit it: `npx shadcn@latest add enqop/livery/button --overwrite` |
| `cli/` | The labs and the incident in a terminal |
| `.claude/skills/` | Mentor, coach, investigator and lab author. Plain Markdown, for any agent |
| `.learner/` | What this person did. Ignored by git. Never commit it |

## Commands

```
npm run dev        the site, and it writes progress to .learner/
npm run check      types, tests and design rules
npm run browser    goes through the built site in Chrome. Run `npm run build` first
npm run lab        the labs in the terminal
npm run incident   the incident in the terminal
```

## When you teach

The person is here to understand. Don't solve a lab for them unless they ask you to, and don't tell them about hidden cases. The skill `mentor` has more.

## When you write

Plain sentences and short words. Say what happens, not how bad it is. UI text follows the same rule. Components come from `src/components/ui`. Read [the page of a component](https://github.com/enqop/livery/tree/main/docs/components) before you use it, and finish with `npm run livery`.
