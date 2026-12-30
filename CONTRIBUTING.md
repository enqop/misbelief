# Contributing

The most useful thing you can send is a case we got wrong.

- **A repair that passes and shouldn't**, or one that fails and shouldn't. Open an issue with the code. This is the most valuable report there is, because people trust the verdict.
- **A breach we describe wrongly**, or a control whose effect you'd judge differently. Bring a source.
- **A drill** from code you have really seen, with its twin that is fine.
- **A lab.** `.claude/skills/new-lab/SKILL.md` says what makes one good. It is written for agents and reads just as well for people.

## Run it

You need Node 22.18 or newer.

```
npm ci --ignore-scripts
npm run dev
npm run check
```

A new lab is one file in `src/labs/` and one line in `src/labs/index.ts`. It gets its tests by being in that list: it opens unsolved, the known attack works, the first code fails a hidden attack, and the solution passes everything.

## Safety

Labs run in the browser and talk to nothing. Don't add anything that sends a request to a real system, and don't add code that would work as an attack tool outside its lab. Use names ending in `.example` and addresses such as `192.0.2.1`.
