import { Accordion } from "@/components/ui/accordion.tsx";
import { Alert } from "@/components/ui/alert.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button, ButtonLink } from "@/components/ui/button.tsx";
import { CodeBlock } from "@/components/ui/code-block.tsx";
import { DescriptionList } from "@/components/ui/description-list.tsx";
import { RadioGroup } from "@/components/ui/radio-group.tsx";
import { Steps } from "@/components/ui/steps.tsx";
import { ToggleGroup } from "@/components/ui/toggle-group.tsx";
import { ArrowRight, Check, EyeOff, Lightbulb, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { beliefById } from "../content/beliefs.ts";
import type { Input, Lab, Verdict } from "../engine/types.ts";
import { labs } from "../labs/index.ts";
import { markLab, save, useProgress } from "../lib/progress.ts";
import { go } from "../lib/router.ts";
import { gradeLab } from "../lib/run.ts";
import { firstInput, hostileInputs, usePlay } from "../lib/useplay.ts";
import { colour } from "../ui/code.tsx";
import { Editor } from "../ui/editor.tsx";
import { focusOn } from "../ui/guard.tsx";
import { Extra } from "../ui/extras.tsx";
import { Fields } from "../ui/fields.tsx";
import { Prose } from "../ui/text.tsx";
import { Legend, Xray } from "../ui/xray.tsx";

export type Stage = "break" | "repair" | "keep";
const STAGES: Stage[] = ["break", "repair", "keep"];

function Hints({ list, onOpen }: { list: string[]; onOpen: () => void }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="flex flex-col items-start gap-3">
      {open > 0 && <ol className="enter-list flex flex-col gap-3">{list.slice(0, open).map((hint, i) => <li key={hint} className="type-body flex gap-3"><Lightbulb aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" /><span><span className="sr-only">Hint {i + 1}: </span><Prose>{hint}</Prose></span></li>)}</ol>}
      {open < list.length && <Button variant="ghost" size="sm" onClick={() => { setOpen(open + 1); onOpen(); }}><Lightbulb /> {open === 0 ? "Give me a hint" : "One more hint"}</Button>}
    </div>
  );
}

function Tools({ lab }: { lab: Lab }) {
  return <DescriptionList items={lab.tools.map(([name, what]) => ({ term: <code className="code-text">{name}</code>, description: <Prose>{what}</Prose> }))} />;
}

function Break({ lab }: { lab: Lab }) {
  const [input, setInput] = useState<Input>(() => firstInput(lab));
  const result = usePlay(lab, lab.source, input);
  const progress = useProgress().labs[lab.id];
  const won = result?.won ?? false;
  const first = firstInput(lab);
  const touched = Object.keys(first).some((name) => first[name] !== input[name]);
  useEffect(() => { if (won) save((now) => (now.labs[lab.id]?.broken ? now : { ...now, labs: { ...now.labs, [lab.id]: { ...now.labs[lab.id], broken: Date.now() } } })); }, [won, lab.id]);
  return (
    <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
      <div className="flex flex-col gap-8 lg:sticky lg:top-24 lg:self-start">
        <div className="flex flex-col gap-2">
          <h2 className="type-heading">{lab.goal}</h2>
        </div>
        <Fields lab={lab} input={input} onChange={setInput} />
        <div aria-live="polite" className="break-words">
          {result && (touched || result.won) && <Alert tone={result.won ? "success" : "info"} title={result.won ? "You did it" : "Not yet"}>{result.say}</Alert>}
        </div>
        {won || progress?.broken
          ? <div className="flex flex-col items-start gap-3"><Button size="lg" onClick={() => go(`/labs/${lab.id}/repair`)}>Now repair it <ArrowRight /></Button></div>
          : (
            <div className="flex flex-wrap gap-2">
              <Hints list={lab.hints.attack} onOpen={() => markLab(lab.id, { hints: (progress?.hints ?? 0) + 1 })} />
              <Button variant="ghost" size="sm" onClick={() => setInput({ ...firstInput(lab), ...lab.exploit })}>Show me the attack</Button>
            </div>
          )}
      </div>
      <div className="flex min-w-0 flex-col gap-8">
        <CodeBlock title={lab.file} code={lab.source.trimEnd()} renderLine={colour} />
        <section className="flex flex-col gap-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h2 className="type-heading">What happens inside</h2><Legend /></div>
          {result ? <Xray steps={result.steps} inputs={hostileInputs(lab, input)} /> : <p className="type-body text-muted-foreground">Starting the system.</p>}
        </section>
      </div>
    </div>
  );
}

function Results({ verdict, stale }: { verdict: Verdict; stale: boolean }) {
  if (verdict.error) return <Alert tone="destructive" title="The code doesn't run">{verdict.error}</Alert>;
  const groups = [["user", "People who need it"], ["attack", "People who attack it"]] as const;
  return (
    <div className={`flex flex-col gap-7 transition-opacity ${stale ? "opacity-55" : ""}`}>
      {groups.map(([side, title]) => (
        <div key={side} className="flex flex-col gap-3">
          <h3 className="type-label">{title}</h3>
          <ul className="enter-list flex flex-col gap-3">
            {verdict.results.filter((one) => one.side === side).map((one) => (
              <li key={one.name} className="flex gap-3">
                <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${one.problem ? "bg-destructive-soft text-destructive-text" : "bg-success-soft text-success-text"}`}>{one.problem ? <X aria-label="Failed" className="size-3.5" /> : <Check aria-label="Passed" className="size-3.5" />}</span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="type-body">{one.name}{one.hidden && <Badge className="ms-2 align-middle"><EyeOff aria-hidden="true" /> new to you</Badge>}</span>
                  {one.problem && <span className="type-small break-words text-destructive-text">{one.problem}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** The attack that worked before, against the code as it is now. */
function Rerun({ lab, source }: { lab: Lab; source: string }) {
  const [input, setInput] = useState<Input>(() => ({ ...firstInput(lab), ...lab.exploit }));
  const [whose, setWhose] = useState("mine");
  const first = whose === "first";
  const result = usePlay(lab, first ? lab.source : source, input);
  return (
    <section className="flex flex-col gap-8 border-separator border-t pt-12">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2"><h2 className="type-heading">The same attack, before and after</h2><Legend /></div>
      <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <ToggleGroup label="Whose code runs" items={[{ value: "first", label: "The first code" }, { value: "mine", label: "Your code" }]} value={whose} onValueChange={setWhose} className="self-start" />
          <Fields lab={lab} input={input} onChange={setInput} />
          {result && <div aria-live="polite" className="break-words"><Alert tone={result.broken ? "warning" : result.won ? "destructive" : "success"} title={result.broken ? "The code itself doesn't work" : result.won ? (first ? "This attack worked" : "This attack still works") : "This attack fails"}>{result.say}</Alert></div>}
        </div>
        <div className="min-w-0">{result && <Xray steps={result.steps} inputs={hostileInputs(lab, input)} />}</div>
      </div>
    </section>
  );
}

function Repair({ lab }: { lab: Lab }) {
  const progress = useProgress();
  const mine = progress.labs[lab.id];
  const source = progress.code[lab.id] ?? lab.source;
  const [verdict, setVerdict] = useState<{ of: string; verdict: Verdict }>();
  const [busy, setBusy] = useState(false);
  const answer = useRef<HTMLDivElement>(null);
  const setSource = (text: string) => save((now) => ({ ...now, code: { ...now.code, [lab.id]: text } }));
  const check = async (text = source) => {
    setBusy(true);
    const result = await gradeLab(lab.id, text);
    setVerdict({ of: text, verdict: result });
    setBusy(false);
    // On a small screen the answer is below the editor.
    requestAnimationFrame(() => focusOn(answer.current, (answer.current?.getBoundingClientRect().top ?? 0) > innerHeight * 0.7 || (answer.current?.getBoundingClientRect().top ?? 0) < 0));
    markLab(lab.id, { tries: (mine?.tries ?? 0) + 1, ...(result.ok && !mine?.repaired ? { repaired: Date.now() } : {}) });
  };
  const fresh = verdict?.of === source;
  const failed = verdict?.verdict.results.filter((one) => one.problem) ?? [];
  const users = failed.filter((one) => one.side === "user").length;
  const attacks = failed.length - users;
  const shown = lab.cases.filter((one) => !one.hidden);
  return (
    <div className="flex flex-col gap-16">
    <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="measure flex flex-col gap-2">
          <h2 data-arrive className="type-heading">Change the code until attacks fail and people don't</h2>
          <p className="type-body text-muted-foreground">Your code is run, not read. Some of the attacks are new to you, so a list of forbidden words won't last.</p>
        </div>
        <Editor file={lab.file} label={`Code of ${lab.file}`} value={source} onChange={setSource} />
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" loading={busy} onClick={() => check()}>Run it against everyone</Button>
          <Button variant="ghost" onClick={() => setSource(lab.source)}><RotateCcw /> Start over</Button>
        </div>
        <Accordion items={[{ title: "What the code can use", content: <Tools lab={lab} /> }]} />
        <Hints list={lab.hints.fix} onOpen={() => markLab(lab.id, { hints: (mine?.hints ?? 0) + 1 })} />
        {(mine?.tries ?? 0) >= 2 && !mine?.repaired && <Button variant="link" className="self-start" onClick={() => { setSource(lab.solution); markLab(lab.id, { gaveUp: true }); }}>Put a working repair into the editor, and read it</Button>}
      </div>
      <div ref={answer} tabIndex={-1} aria-label="Verdict" role="group" className="flex min-w-0 scroll-mt-24 flex-col gap-7 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto">
        {verdict ? (
          <>
            {verdict.verdict.ok
              ? <Alert tone="success" title="It holds" action={<Button size="sm" onClick={() => go(`/labs/${lab.id}/keep`)}>Keep what you learned <ArrowRight /></Button>}>Every attack failed, also the ones you hadn't seen, and everyone who needs it can still use it.</Alert>
              : !verdict.verdict.error && <Alert tone="warning" title={[attacks > 0 && `${attacks} ${attacks === 1 ? "attack gets" : "attacks get"} through`, users > 0 && `${users} ${users === 1 ? "user is" : "users are"} locked out`].filter(Boolean).join(", ")}>{fresh ? "Read what went wrong, and change the code." : "You have changed the code since. Run it again."}</Alert>}
            <Results verdict={verdict.verdict} stale={!fresh} />
          </>
        ) : (
          <div className="flex flex-col gap-4">
            <h3 className="type-label">Who will try it</h3>
            <ul className="flex flex-col gap-2.5">{shown.map((one) => <li key={one.name} className="type-body flex items-baseline gap-3"><Badge tone={one.side === "user" ? "info" : "destructive"}>{one.side === "user" ? "needs it" : "attacks it"}</Badge><span>{one.name}</span></li>)}</ul>
            <p className="type-small text-muted-foreground">And {lab.cases.length - shown.length} more that you'll meet when you run it.</p>
          </div>
        )}
      </div>
    </div>
    <Rerun lab={lab} source={source} />
    </div>
  );
}

function Keep({ lab }: { lab: Lab }) {
  const [choice, setChoice] = useState<string>("");
  const next = labs[labs.indexOf(lab) + 1];
  const belief = beliefById[lab.belief];
  const right = Number(choice) === lab.question.answer;
  const { why } = lab;
  const done = useProgress().labs;
  const family = labs.filter((one) => one.belief === lab.belief);
  const left = family.filter((one) => !done[one.id]?.repaired);
  return (
    <div className="flex flex-col gap-16">
      <div className="grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-2">
        <section className="flex flex-col gap-3"><h2 data-arrive className="type-heading">What the code believed</h2><p className="type-body measure"><Prose>{why.cause}</Prose></p></section>
        <section className="flex flex-col gap-3"><h2 className="type-heading">Why the repair holds</h2><p className="type-body measure"><Prose>{why.cure}</Prose></p></section>
        <section className="flex flex-col gap-3"><h2 className="type-heading">Repairs that only look right</h2><ul className="flex flex-col gap-3">{why.traps.map((trap) => <li key={trap} className="type-body measure flex gap-3"><X aria-hidden="true" className="mt-1 size-4 shrink-0 text-destructive-text" /><span><Prose>{trap}</Prose></span></li>)}</ul></section>
        <section className="flex flex-col gap-3"><h2 className="type-heading">Where you'll meet it again</h2><ul className="flex flex-col gap-3">{why.elsewhere.map((place) => <li key={place} className="type-body measure flex gap-3"><ArrowRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" /><span><Prose>{place}</Prose></span></li>)}</ul></section>
      </div>
      <Extra lab={lab.id} />
      <section className="measure flex flex-col gap-5">
        <h2 className="type-heading">Does it hold in a new place?</h2>
        <RadioGroup variant="card" label={<span className="type-body font-normal"><Prose>{lab.question.ask}</Prose></span>} value={choice} onValueChange={(value) => { setChoice(value); if (Number(value) === lab.question.answer) markLab(lab.id, { answered: true }); }}
          items={lab.question.options.map((label, i) => ({ value: String(i), label }))} />
        <div aria-live="polite">{choice !== "" && <Alert tone={right ? "success" : "warning"} title={right ? "Yes" : "No. Think about who writes which part"}>{right ? <Prose>{lab.question.because}</Prose> : "Choose again."}</Alert>}</div>
      </section>
      <div className="flex flex-wrap items-end justify-between gap-8">
        <div className="flex flex-col gap-2"><h2 className="type-label">Read more</h2><ul className="flex flex-col gap-1.5">{why.more.map((one) => <li key={one.url}><a className="link type-body" href={one.url} target="_blank" rel="noreferrer">{one.title}</a></li>)}</ul></div>
        {next ? <ButtonLink size="lg" href={`#/labs/${next.id}`}>Next: {next.title} <ArrowRight /></ButtonLink> : <ButtonLink size="lg" href="#/incident">Next: a real morning <ArrowRight /></ButtonLink>}
      </div>
      <section className="flex flex-col gap-3 border-separator border-t pt-10">
        <p className="type-small text-muted-foreground">{left.length === 0 ? "You have taken this belief apart" : `${family.length - left.length} of ${family.length} labs about this belief are repaired`}</p>
        <p className={`type-title max-w-[26ch] ${left.length === 0 ? "line-through decoration-2 decoration-muted-foreground" : ""}`}>“{belief.says}”</p>
        <p className="type-lead measure">{belief.truth}</p>
        <p className="type-body text-muted-foreground">{left.length > 0 && <>Still open: {left.map((one, i) => <span key={one.id}>{i > 0 && ", "}<a className="link" href={`#/labs/${one.id}`}>{one.title}</a></span>)}. </>}<a className="link" href="#/drills">Look for it in pull requests</a>.</p>
      </section>
    </div>
  );
}

export function LabPage({ lab, stage }: { lab: Lab; stage: Stage }) {
  const at = STAGES.indexOf(stage);
  return (
    <main className="page flex flex-col gap-12 py-12 lg:py-16">
      <header className="grid grid-cols-1 items-end gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="flex flex-col gap-4">
          <p className="type-body text-muted-foreground"><a className="link" href="#/labs">Labs</a><span aria-hidden="true"> / </span>“{beliefById[lab.belief].says}”</p>
          <h1 className="type-title">{lab.title}</h1>
          <p className="type-body measure"><Prose>{lab.scene}</Prose></p>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2"><Badge>{lab.topic}</Badge><Badge>about {lab.minutes} minutes</Badge></div>
          <Steps current={at} label="This lab" items={[{ label: "Break it", href: `#/labs/${lab.id}` }, { label: "Repair it", href: `#/labs/${lab.id}/repair` }, { label: "Keep it", href: `#/labs/${lab.id}/keep` }]} />
        </div>
      </header>
      {stage === "break" ? <Break key={lab.id} lab={lab} /> : stage === "repair" ? <Repair key={lab.id} lab={lab} /> : <Keep key={lab.id} lab={lab} />}
    </main>
  );
}
