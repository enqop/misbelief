import { Badge } from "@/components/ui/badge.tsx";
import { ButtonLink } from "@/components/ui/button.tsx";
import { CodeBlock } from "@/components/ui/code-block.tsx";
import { Field } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { beliefById, beliefs } from "../content/beliefs.ts";
import feed from "../content/feed.json";
import type { BeliefId } from "../engine/types.ts";
import { labs } from "../labs/index.ts";
import { dueDrills, useProgress } from "../lib/progress.ts";
import { usePlay } from "../lib/useplay.ts";
import { login } from "../labs/login.ts";
import { Prose } from "../ui/text.tsx";
import { Legend, Xray } from "../ui/xray.tsx";

const date = (text: string) => new Date(`${text.replaceAll(".", "-")}T12:00:00Z`).toLocaleDateString("en", { day: "numeric", month: "long", timeZone: "UTC" });

/** The first thing on the page is the first attack. */
function Door() {
  const [input, setInput] = useState({ email: "ada@harbor.example", password: "" });
  const result = usePlay(login, login.source, input);
  const set = (name: string) => (event: React.ChangeEvent<HTMLInputElement>) => setInput({ ...input, [name]: event.target.value });
  const broken = result?.say.startsWith("The database refused");
  const other = /^You are signed in as (\S+)\./.exec(result?.say ?? "")?.[1];
  const quoted = `${input.email}${input.password}`.includes("'");
  return (
    <div className="surface grid grid-cols-1 gap-x-14 gap-y-9 p-6 sm:p-9 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:p-11">
      <div className="flex flex-col gap-5">
        <Field label="Email"><Input value={input.email} onChange={set("email")} className="font-mono" spellCheck={false} autoComplete="off" autoCapitalize="off" /></Field>
        <Field label="Password"><Input value={input.password} onChange={set("password")} className="font-mono" spellCheck={false} autoComplete="off" autoCapitalize="off" /></Field>
        <p aria-live="polite" className="type-body">
          {result?.won ? <><strong>You are signed in as Ada.</strong> {/--|\/\*/.test(input.email) ? "Nobody asked for her password, because you turned that question into a comment." : "You added words of your own to the question, and now the answer is yes."}</>
            : other ? <>You are signed in as {other}. You are inside, but Ada is the admin. Put her address before the quote.</>
            : broken && /'\s*-/.test(input.email) ? <>Almost. It takes two dashes, <code className="code-text">--</code>, to turn the rest into a comment.</>
            : broken ? <>The database stumbled over your quote. So it read it. Now add <code className="code-text">--</code> after the quote.</>
            : quoted ? <>Your quote ended the email, and the database reads what follows as part of its question. No row fits yet. End the email with <code className="code-text">' --</code>.</>
            : <>You don't know Ada's password. Type a single quote <code className="code-text">'</code> after the email, and watch.</>}
        </p>
        {result?.won && <ButtonLink href="#/labs/login/repair" className="self-start">Repair this door <ArrowRight /></ButtonLink>}
      </div>
      <div className="flex min-w-0 flex-col gap-5 lg:min-h-[27rem]">
        <Legend />
        {result && <Xray as="h2" steps={result.steps.slice(0, 2)} inputs={[input.email, input.password]} />}
      </div>
    </div>
  );
}

function Beliefs() {
  const progress = useProgress();
  const most = Math.max(...Object.values(feed.counts));
  return (
    <ol className="flex flex-col">
      {beliefs.map((belief) => {
        const count = feed.counts[belief.id];
        return (
          <li key={belief.id} className="grid grid-cols-1 gap-x-12 gap-y-4 border-separator border-t py-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-2">
              <h3 className="type-title">“{belief.says}”</h3>
              <p className="type-body measure text-muted-foreground">{belief.truth}</p>
            </div>
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="h-3 rounded-full bg-foreground" style={{ width: `calc(${(count / most) * 62}% + 0.35rem)` }} />
                <span className="type-label tabular-nums">{count}<span className="sr-only"> known exploited vulnerabilities</span></span>
              </div>
              <ul className="flex flex-wrap gap-x-6 gap-y-2">
                {labs.filter((lab) => lab.belief === belief.id).map((lab) => (
                  <li key={lab.id} className="flex items-center gap-2"><a className="link type-body" href={`#/labs/${lab.id}`}>{lab.title}</a>{progress.labs[lab.id]?.repaired && <Badge tone="success">repaired</Badge>}</li>
                ))}
              </ul>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const rooms = [
  { href: "#/incident", title: "Something is wrong at Harbor", text: "It is 9:00, and an alarm rings. Search the logs, decide, and live with it. The attacker keeps working while you read." },
  { href: "#/map", title: "Defend it for five years", text: "Buy defences for a small company. After each year someone looks for the cheapest way that is left." },
  { href: "#/breaches", title: "Replay ten breaches", text: "From Equifax to 1Password. You may change one thing. Choose it, and see how far they get." },
  { href: "#/drills", title: "Read a pull request", text: "Real-looking code, a minute each. About half of it is fine, and saying so counts." },
];

export function Home() {
  const progress = useProgress();
  const next = labs.find((lab) => !progress.labs[lab.id]?.repaired);
  const started = Object.keys(progress.labs).length > 0;
  const known = progress.labs.login?.repaired !== undefined;
  const due = dueDrills(progress).length;
  const share = Math.round(((feed.counts.data + feed.counts.size) / feed.total) * 100);
  return (
    <main>
      <section className="page flex flex-col gap-14 pt-14 pb-20 lg:pt-20 lg:pb-28">
        <div className="flex flex-col items-start gap-6">
          <h1 className="type-display max-w-[17ch]">Every breach begins with something someone believed.</h1>
          <p className="type-lead measure text-muted-foreground">Learn security by finding out which belief was wrong. You attack small, real systems, look inside while it happens, and repair the code until the attack fails.</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {started && next && <ButtonLink size="lg" href={`#/labs/${next.id}`}>Go on: {next.title} <ArrowRight /></ButtonLink>}
            {due > 0 && <a className="link type-body" href="#/drills">{due} {due === 1 ? "pull request is" : "pull requests are"} due again</a>}
            {(progress.morning?.length ?? 0) > 0 && <a className="link type-body" href="#/incident">Go on with the incident</a>}
          </div>
        </div>
        {!known && <Door />}
        {!started && <p className="type-body text-muted-foreground">Try it above, or <a className="link" href="#/labs/login">start with the first lab</a>. It takes about {login.minutes} minutes.</p>}
      </section>

      <section className="page flex flex-col gap-10 py-16 lg:py-20">
        <div className="flex flex-col gap-4">
          <h2 className="type-title max-w-[24ch]">Nine beliefs, and what they did</h2>
          <p className="type-body measure text-muted-foreground">The US agency CISA lists every vulnerability that is known to be used by attackers. On {date(feed.version)} there were {feed.total.toLocaleString("en")}. We put each one under the belief it began with. Two beliefs explain {share}% of the list. For {feed.unclear}, the list doesn't say enough.</p>
        </div>
        <Beliefs />
        <p className="type-small measure text-muted-foreground">The list counts holes in products. Wrong rights, stolen keys and unread alarms seldom get a number there, so the small bars are not small problems. Look at the breaches.</p>
      </section>

      <section className="page grid grid-cols-1 gap-x-16 gap-y-10 py-16 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:py-20">
        <div className="flex flex-col gap-3">
          <h2 className="type-title">The newest on the list</h2>
          <p className="type-body text-muted-foreground">New names, old beliefs. The list is fetched again every week.</p>
        </div>
        <ul className="flex flex-col">
          {feed.latest.slice(0, 6).map((one) => {
            const belief = one.belief ? beliefById[one.belief as BeliefId] : null;
            const lab = belief && labs.find((item) => item.belief === belief.id);
            return (
              <li key={one.id} className="flex flex-col gap-1.5 border-separator border-t py-5 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1"><h3 className="type-subheading">{one.product}</h3><a className="link type-small text-muted-foreground" href={`https://nvd.nist.gov/vuln/detail/${one.id}`} target="_blank" rel="noreferrer">{one.id}</a><span className="type-small text-muted-foreground">{date(one.added)}</span></div>
                <p className="type-body measure text-muted-foreground"><Prose>{one.what.length > 230 ? `${one.what.slice(0, one.what.lastIndexOf(" ", 230))}…` : one.what}</Prose></p>
                {belief && lab && <p className="type-body">“{belief.says}” <a className="link" href={`#/labs/${lab.id}`}>Try the same mistake</a></p>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="page flex flex-col gap-10 py-16 lg:py-20">
        <h2 className="type-title max-w-[24ch]">When you know the pieces, put them together</h2>
        <ul className="grid grid-cols-1 gap-x-16 gap-y-10 sm:grid-cols-2">
          {rooms.map((room) => <li key={room.href} className="flex flex-col gap-2"><h3 className="type-heading"><a className="link" href={room.href}>{room.title}</a></h3><p className="type-body measure text-muted-foreground">{room.text}</p></li>)}
        </ul>
      </section>

      <section className="page grid grid-cols-1 gap-x-16 gap-y-10 py-16 lg:grid-cols-2 lg:py-20">
        <div className="flex flex-col gap-4">
          <h2 className="type-title">A mentor that can't flatter you</h2>
          <p className="type-body measure text-muted-foreground">Clone the repository and open it in Claude Code. The mentor knows what you have done and asks before it tells. The coach reads your own code with the nine beliefs. When you hand in a repair, they don't judge it. They run it against the attacks, and both of you read the result.</p>
          <p className="type-body measure text-muted-foreground">Other coding agents can read the same files.</p>
        </div>
        <CodeBlock title="In Claude Code" code={"/mentor       Learn the next belief, by questions\n/coach        Read my own code with the nine beliefs\n/investigate  Work on an incident with a partner\n/new-lab      Turn a fresh vulnerability into a lab"} />
      </section>
    </main>
  );
}
