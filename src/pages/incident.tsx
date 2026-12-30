import { Alert, Badge, Button, Dialog, DialogContent, DialogFooter, Field, RadioGroup, Select, Stat, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Textarea, Timeline } from "@enqop/livery";
import { ArrowRight, RotateCcw, Search } from "lucide-react";
import { useState } from "react";
import { act, type ActionKind, begin, causes, clock, END, type Incident, pass, report, START, targets } from "../engine/incident.ts";
import { execute, parse, type Result } from "../engine/sql.ts";
import { save, useProgress } from "../lib/progress.ts";

const ABOUT: Record<string, string> = {
  cloud: "Calls to the cloud, by programs and their keys",
  code: "Who did what in the code repositories",
  signins: "People signing in",
  laptops: "Programs that ran on work computers",
};
const STARTERS = [
  { label: "What has ci-deploy done?", sql: "SELECT time, action, target, ip, records FROM cloud\nWHERE who = 'ci-deploy' ORDER BY time DESC LIMIT 20" },
  { label: "Who else has read customer data?", sql: "SELECT who, count(*) AS times, sum(records) AS records FROM cloud\nWHERE target = 'harbor-customers' GROUP BY who" },
];
const KINDS: { value: ActionKind; label: string; verb: string }[] = [
  { value: "key", label: "Replace a key", verb: "Replace this key" },
  { value: "person", label: "End someone's sessions and tokens", verb: "Sign them out everywhere" },
  { value: "laptop", label: "Take a laptop off the network", verb: "Take it off the network" },
  { value: "ip", label: "Block an address", verb: "Block this address" },
];

function Console({ state, onRun }: { state: Incident; onRun: () => void }) {
  const [sql, setSql] = useState(STARTERS[0]?.sql ?? "");
  const [result, setResult] = useState<Result | string>();
  const run = (text = sql) => {
    try {
      setResult(execute(parse(text), state.tables));
      onRun();
    } catch (error) { setResult((error as Error).message); }
  };
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <h2 className="type-heading">Search the logs</h2>
      <Field label="Query" description="A search takes two minutes. Ctrl or ⌘ and Enter runs it.">
        <Textarea className="font-mono" spellCheck={false} value={sql} onChange={(event) => setSql(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); run(); } }} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => run()}><Search /> Search</Button>
        {STARTERS.map((one) => <Button key={one.label} variant="ghost" onClick={() => { setSql(one.sql); run(one.sql); }}>{one.label}</Button>)}
      </div>
      <div aria-live="polite">
        {typeof result === "string" && <Alert tone="destructive" title="The query doesn't work">{result}.</Alert>}
        {result && typeof result !== "string" && (
          <div className="flex flex-col gap-2">
            <p className="type-small text-muted-foreground">{result.rows.length} {result.rows.length === 1 ? "row" : "rows"}{result.rows.length > 200 && ", the first 200 are shown"}</p>
            {result.rows.length > 0 && (
              <Table label="Result" stickyHeader containerClassName="max-h-[26rem]">
                <TableHeader><TableRow>{result.columns.map((column, i) => <TableHead key={i}>{column}</TableHead>)}</TableRow></TableHeader>
                <TableBody>{result.rows.slice(0, 200).map((row, i) => <TableRow key={i}>{row.map((cell, j) => <TableCell key={j} className="code-text whitespace-nowrap">{cell === null ? "–" : typeof cell === "number" ? cell.toLocaleString("en") : String(cell)}</TableCell>)}</TableRow>)}</TableBody>
              </Table>
            )}
          </div>
        )}
      </div>
      <dl className="grid grid-cols-1 gap-x-10 gap-y-4 sm:grid-cols-2">
        {Object.entries(state.tables).map(([name, rows]) => (
          <div key={name} className="flex flex-col gap-0.5"><dt className="type-label"><code className="code-text font-bold">{name}</code></dt><dd className="type-small text-muted-foreground">{ABOUT[name]}. Columns: <code className="code-text">{Object.keys(rows[0] ?? {}).join(", ")}</code></dd></div>
        ))}
      </dl>
    </section>
  );
}

function Ending({ state, cause, onAgain }: { state: Incident; cause: string; onAgain: () => void }) {
  const result = report(state, cause);
  const story = [...state.log, ...state.secret].sort((a, b) => a.at - b.at);
  return (
    <main className="page flex flex-col gap-14 py-12 lg:py-16">
      <header className="flex flex-col gap-4">
        <h1 className="type-title">{result.contained ? "It is over" : "You thought it was over"}</h1>
        <p className="type-lead measure">{result.ending}</p>
      </header>
      <div className="grid gap-x-10 gap-y-8 sm:grid-cols-3">
        <Stat label="Records lost" value={state.lost.toLocaleString("en")} note={state.lost <= 200_000 ? "You were quick" : "Each twelve minutes cost 40,000"} />
        <Stat label="Minutes the shop was down" value={state.outage} note="Because of what you did" />
        <Stat label="How it began" value={cause === "challenge" ? "Found" : "Not found"} note={causes.find((one) => one.value === "challenge")?.label} />
      </div>
      <div className="grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-2">
        <section className="flex flex-col gap-6">
          <h2 className="type-heading">Both sides of the morning</h2>
          <Timeline items={[
            { time: "16:41", tone: "destructive", title: "The day before: Noor runs a coding challenge from a recruiter", description: "It reads the token of the code tool from a file." },
            { time: "02:16", tone: "destructive", title: "The attacker takes the deploy key", description: "They push a workflow that prints the secret, and delete it again." },
            { time: "02:41", tone: "destructive", title: "They make a second key, for backup-svc", description: "It is for the case that someone finds the first one." },
            ...story.map((entry) => ({ time: clock(entry.at), title: entry.text, tone: entry.who === "attacker" ? "destructive" as const : entry.who === "you" ? "info" as const : "neutral" as const, description: entry.who === "attacker" ? "You couldn't see this" : undefined })),
          ]} />
        </section>
        <section className="flex flex-col gap-6">
          <h2 className="type-heading">What to keep</h2>
          <ul className="flex flex-col gap-4">
            {[
              "The alarm named a key, and the key was the last thing they took. Ask where it came from, and then ask again.",
              "Look for what the attacker made, not only for what they used. A second key is the first thing a careful one creates.",
              "Close the source before you replace what came out of it. Otherwise the new key goes the way of the old one.",
              "Blocking an address feels good and buys minutes.",
              "Switching everything off is allowed. It is a decision with a price, and sometimes it is the cheap one.",
            ].map((text) => <li key={text} className="type-body measure flex gap-3"><ArrowRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />{text}</li>)}
          </ul>
          <p className="type-body measure">Much of this morning happened to 1Password in November 2026. <a className="link" href="#/breaches/1password">Read what they reported</a>.</p>
          <Button className="self-start" onClick={onAgain}><RotateCcw /> Start the morning again</Button>
        </section>
      </div>
    </main>
  );
}

export function IncidentPage() {
  const before = useProgress().incident;
  const [state, setState] = useState<Incident>();
  const [kind, setKind] = useState<ActionKind>("key");
  const [target, setTarget] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [cause, setCause] = useState("");
  const [ended, setEnded] = useState(false);
  const start = () => { setState(begin()); setEnded(false); setCause(""); setTarget(null); };

  if (!state) return (
    <main className="page flex flex-col items-start gap-8 py-14 lg:py-20">
      <h1 className="type-title max-w-[20ch]">It is 9:00, and an alarm rings</h1>
      <div className="measure flex flex-col gap-4">
        <p className="type-lead">You are on call at Harbor. The key that deploys the shop has just read 40,000 customer records. It has never done that before.</p>
        <p className="type-body text-muted-foreground">You have three hours. Each search takes two minutes and each action takes four, and the clock only moves when you do something. The attacker uses the same clock. When you think it is over, say so. Then you will see if it was.</p>
        <p className="type-body text-muted-foreground">You can search with SQL. Two searches are prepared, and the rest is up to you.</p>
      </div>
      <Button size="lg" onClick={start}>Answer the alarm</Button>
      {before && <p className="type-small text-muted-foreground">Last time you lost {before.lost.toLocaleString("en")} records and reached {before.stars} of 3 goals.</p>}
    </main>
  );
  const finish = () => {
    setAsking(false);
    setEnded(true);
    const result = report(state, cause);
    save((now) => ({ ...now, incident: { stars: result.stars, lost: state.lost, at: Date.now() } }));
    window.scrollTo({ top: 0 });
  };
  if (ended) return <Ending state={state} cause={cause} onAgain={start} />;

  const timeUp = state.now >= END;
  const action = KINDS.find((one) => one.value === kind) as (typeof KINDS)[number];
  return (
    <main className="page flex flex-col gap-12 py-12 lg:py-16">
      <header className="flex flex-wrap items-end justify-between gap-8">
        <h1 className="type-title">Something is wrong at Harbor</h1>
        <div className="flex flex-wrap gap-x-12 gap-y-6">
          <Stat label="Time" value={clock(state.now)} note={`${END - state.now} minutes left of ${END - START}`} />
          <Stat label="Records lost, that you know of" value={state.lost.toLocaleString("en")} />
        </div>
      </header>
      {timeUp && <Alert tone="warning" title="It is noon. The press is calling" action={<Button size="sm" onClick={() => setAsking(true)}>Say what happened</Button>}>You have to say something now.</Alert>}
      <div className="grid grid-cols-1 gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)]">
        <Console state={state} onRun={() => { if (!timeUp) setState((now) => now && pass(now, 2)); }} />
        <div className="flex flex-col gap-10">
          <section className="flex flex-col gap-5">
            <h2 className="type-heading">Do something</h2>
            <Field label="Action"><Select items={KINDS} value={kind} onValueChange={(value) => { if (value) { setKind(value as ActionKind); setTarget(null); } }} /></Field>
            <Field label="Which one"><Select items={targets[kind].map((value) => ({ value, label: value }))} value={target} onValueChange={setTarget} /></Field>
            <Button variant="secondary" className="self-start" disabled={!target || timeUp} onClick={() => { if (target) { setState(act(state, { kind, target })); setTarget(null); } }}>{action.verb}</Button>
            <Switch label="Customer data is switched off" description="The shop is closed while this is on." checked={state.shopOff} disabled={timeUp} onCheckedChange={() => setState(act(state, { kind: "shop", target: "everything" }))} />
          </section>
          <section className="flex flex-col gap-5">
            <h2 className="type-heading">What happened so far</h2>
            <Timeline items={[...state.log].reverse().map((entry, i) => ({ time: clock(entry.at), title: entry.text, tone: entry.text.startsWith("Alarm") ? "destructive" as const : entry.who === "you" ? "info" as const : i === 0 ? "signal" as const : "neutral" as const }))} />
          </section>
          <Button className="self-start" onClick={() => setAsking(true)}>It is over</Button>
        </div>
      </div>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent title="Before you tell everyone">
          <div className="flex flex-col gap-4"><RadioGroup label="How did it begin?" items={causes} value={cause} onValueChange={setCause} /><Badge>You can only say it once</Badge></div>
          <DialogFooter><Button variant="ghost" onClick={() => setAsking(false)}>Not yet</Button><Button disabled={cause === ""} onClick={finish}>Say that it is over</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
