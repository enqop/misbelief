<div align="center">

# Misbelief

**Every breach begins with something someone believed.**

Learn security by finding out which belief was wrong.<br />
You attack small, real systems, look inside while it happens, and repair the code until the attack fails.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/home-dark.png">
  <img src="docs/home-light.png" alt="A sign-in form with a quote in the email field. Next to it, the query that the database receives and the way it reads it. The part that the visitor wrote is marked in red, and the password check is gone." width="860">
</picture>

</div>

## Why another one

Most places that teach security teach you to break in. You find the flag, you get the points, and you move on. An engineer needs the other half: to look at code that seems fine and to know that it isn't, and to repair it without locking out the people who use it.

Lists of attacks grow every week. The mistakes under them don't. They are nine sentences that sound reasonable:

| Someone believed | and then |
| --- | --- |
| "It's only data." | data was read as instructions |
| "It came from them." | nobody asked for proof |
| "They're signed in, so it's fine." | one question was answered, and two were needed |
| "Nobody can reach it from outside." | someone inside was sent |
| "Nothing changes in between." | something did |
| "It's encrypted, so it's safe." | the attacker asked about something else |
| "We know what we're running." | a stranger had written it |
| "It will fit." | it didn't |
| "We would notice." | someone else told them |

Each week the site sorts CISA's list of vulnerabilities that attackers really use under these nine sentences. A new name on that list is nearly always an old belief.

## What is in it

**18 labs.** SQL injection, cross-site scripting, prompt injection, tokens, forged requests, certificates, access control, cloud roles, server-side requests, race conditions, password storage, encryption, packages, GitHub Actions, reading and writing past the end of memory, alarms, and choosing what to patch. Each one has three parts:

1. **Break it.** The system runs in your browser. It has a real SQL parser, a real HTML parser, a real stack. What you typed is marked in red wherever it ends up.
2. **Repair it.** You change the code. It is run for the people who need it, against the attacks you know, and against some that you don't.
3. **Keep it.** What the code believed, repairs that only look right, and the same mistake in a place you haven't seen.

<img src="docs/lab.png" alt="The lab about race conditions. Two requests take turns, both read a balance of 100, and both pay out 80." width="860">

**10 breaches**, from Equifax to 1Password, told from the reports of those who investigated them. You may change one thing before it happens, say how far they will get now, and then watch it happen again. Some popular answers change nothing.

**An incident.** It is 9:00, an alarm rings, and the attacker keeps working while you read the logs. You say when it is over. If it wasn't, you see what they did with the rest of the morning.

**A map.** Defend a company for five years, with too little money. Every way in has a price, and the attacker takes the cheapest one that is left.

**34 pull requests** to approve or refuse. About half of them are fine, because a reviewer who finds something every time is as useless as one who never does. You also say how sure you are, and learn whether you know when you know.

## Start

It needs Node 22.18 or newer. There is no account, no server and no tracking.

```
git clone https://github.com/enqop/misbelief
cd misbelief
npm ci --ignore-scripts
npm run dev
```

Everything also works in a terminal:

```
npm run lab                  all labs
npm run lab show login       one lab
npm run lab start login      put its code in a file of yours
npm run lab check login      run your repair against everyone
npm run incident begin
```

## A mentor that can't flatter you

An AI teacher is patient, and it is also easily pleased. It will tell you that your repair looks great. So here the agent never decides whether you are right. It asks, suggests an experiment, and runs your code against the attacks, and then both of you read the result.

Open the repository in Claude Code:

| Skill | |
| --- | --- |
| `/mentor` | Knows what you have done and where you were wrong and sure of it. Asks before it tells |
| `/coach` | Reads your own code with the nine beliefs. Every finding comes with a test that fails |
| `/investigate` | Works on the incident with you, and doesn't know the answer either |
| `/new-lab` | Turns a fresh vulnerability into a lab, a breach or a drill |

They are plain text in [`.claude/skills`](.claude/skills), and [`AGENTS.md`](AGENTS.md) tells other agents where to look. They say what matters and which tools are there, and leave the rest to the agent.

## How far you can trust it

- **A repair that passes is not proven safe.** It holds against the attacks in the lab. [`test/graders.test.ts`](test/graders.test.ts) attacks the graders with repairs that only look right. If you get one through, please [tell us](CONTRIBUTING.md). It is the best report there is.
- **The assistant in the prompt injection lab is not a language model.** It is a simple rule that obeys whatever it reads. A real one obeys only sometimes, which is harder to test and no safer.
- **The red marks are found by comparing texts**, not by following each byte through the program. If a system changes your text beyond recognition, the mark is lost.
- **What a change would have done to a real breach is our judgement.** What happened is from the reports, and each breach links to them.
- **CISA's list counts products, not harm.** Some entries fit no belief, and the site says how many.

## Add to it

See [CONTRIBUTING.md](CONTRIBUTING.md). A lab is one file, and gets its tests by being in the list. [SECURITY.md](SECURITY.md) has the beliefs that this site itself rests on, and what we do about them.

The interface is made with [Livery](https://github.com/enqop/livery), and its components are copied into `src/components`. The license is [MIT](LICENSE).
