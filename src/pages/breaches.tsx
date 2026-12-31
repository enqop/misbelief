import { Alert } from "@/components/ui/alert.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Field } from "@/components/ui/field.tsx";
import { RadioGroup } from "@/components/ui/radio-group.tsx";
import { Select } from "@/components/ui/select.tsx";
import { ArrowLeft, ArrowRight, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { beliefById } from "../content/beliefs.ts";
import { type Breach, breaches } from "../content/breaches.ts";
import { labs } from "../labs/index.ts";
import { save, useProgress } from "../lib/progress.ts";

const labOf = (id: string) => labs.find((lab) => lab.belief === id)?.id;

export function BreachesPage() {
  const progress = useProgress();
  return (
    <main className="page flex flex-col gap-14 py-12 lg:py-16">
      <header className="flex flex-col gap-4">
        <h1 className="type-title">Breaches</h1>
        <p className="type-body measure text-muted-foreground">What happened, from the reports of those who investigated it. Then it is your turn: you may change one thing before it starts. Some popular answers change nothing.</p>
      </header>
      <ul className="flex flex-col">
        {breaches.map((one) => (
          <li key={one.id} className="grid grid-cols-1 gap-x-16 gap-y-2 border-separator border-t py-7 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <div className="flex items-baseline gap-3"><h2 className="type-heading"><a className="link" href={`#/breaches/${one.id}`}>{one.name}</a></h2><span className="type-body text-muted-foreground tabular-nums">{one.year}</span></div>
            <div className="flex flex-col gap-1.5">
              <p className="type-subheading">{one.line}</p>
              <p className="type-body measure text-muted-foreground">{one.cost}</p>
              {(progress.breaches[one.id]?.tried.length ?? 0) > 0 && <p className="type-small text-muted-foreground">You tried {progress.breaches[one.id]?.tried.length} of {one.controls.length} changes.</p>}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function BreachPage({ breach }: { breach: Breach }) {
  const [choice, setChoice] = useState("");
  const [guess, setGuess] = useState<string | null>(null);
  const next = breaches[(breaches.indexOf(breach) + 1) % breaches.length] as Breach;
  const [run, setRun] = useState<{ control: number; at: number }>();
  const heading = useRef<HTMLHeadingElement>(null);
  const control = run ? breach.controls[run.control] : undefined;
  const last = control?.stops ?? breach.moments.length;
  const over = run !== undefined && run.at >= last;

  useEffect(() => {
    if (!run || over) return;
    const timer = setTimeout(() => setRun({ ...run, at: run.at + 1 }), 700);
    return () => clearTimeout(timer);
  }, [run, over]);

  const start = () => {
    const picked = Number(choice);
    setRun({ control: picked, at: 0 });
    const name = String(picked);
    save((now) => ({ ...now, breaches: { ...now.breaches, [breach.id]: { tried: [...new Set([...(now.breaches[breach.id]?.tried ?? []), name])] } } }));
    heading.current?.scrollIntoView({ block: "start", behavior: "auto" });
  };
  return (
    <main className="page flex flex-col gap-14 py-12 lg:py-16">
      <header className="flex flex-col gap-4">
        <p className="type-body text-muted-foreground"><a className="link inline-flex items-center gap-1.5" href="#/breaches"><ArrowLeft aria-hidden="true" className="size-4" /> Breaches</a></p>
        <h1 className="type-title">{breach.name}, {breach.year}</h1>
        <p className="type-lead measure">{breach.line}</p>
        <p className="type-body measure text-muted-foreground">{breach.cost}</p>
      </header>
      <div className="grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <section className="flex flex-col gap-6">
          <h2 ref={heading} className="type-heading scroll-mt-24">{run ? "The same days, with your change" : "What happened"}</h2>
          <ol className="flex flex-col">
            {breach.moments.map((moment, i) => {
              const waiting = run !== undefined && i > run.at;
              const prevented = run !== undefined && i >= last && over;
              return (
                <li key={moment.text} className={`relative flex gap-5 pb-8 last:pb-0 transition-opacity duration-(--duration-slow) ${waiting && !prevented ? "opacity-0" : ""}`}>
                  {i < breach.moments.length - 1 && <span aria-hidden="true" className="absolute start-[0.84375rem] top-8 bottom-0 w-px bg-separator" />}
                  <span className={`type-caption grid size-7 shrink-0 place-items-center rounded-full font-bold ${prevented ? "text-muted-foreground outline outline-input" : run ? "bg-destructive-soft text-destructive-text" : "bg-secondary"}`}>{i + 1}</span>
                  <div className={`flex flex-col gap-1 ${prevented ? "text-muted-foreground" : ""}`}>
                    <span className="type-small text-muted-foreground">{moment.when}{prevented && <strong> · doesn't happen</strong>}</span>
                    <p className={`type-body measure ${prevented ? "line-through decoration-muted-foreground/60" : ""}`}>{moment.text}</p>
                    {moment.belief && !prevented && <p className="type-small text-muted-foreground"><a className="link" href={`#/labs/${labOf(moment.belief)}`}>“{beliefById[moment.belief].says}”</a></p>}
                  </div>
                </li>
              );
            })}
          </ol>
          {over && (
            <div className="border-separator border-t pt-6"><h2 className="type-heading">What to keep</h2><p className="type-body measure mt-2">{breach.lesson}</p><p className="type-body mt-5"><a className="link inline-flex items-center gap-1.5" href={`#/breaches/${next.id}`}>Next: {next.name}, {next.year} <ArrowRight aria-hidden="true" className="size-4" /></a></p></div>
          )}
        </section>
        <section className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          <RadioGroup variant="card" label={<span className="type-heading">You may change one thing</span>} value={choice} onValueChange={(value) => { setChoice(value); setGuess(null); setRun(undefined); }}
            items={breach.controls.map((one, i) => ({ value: String(i), label: one.name }))} />
          {choice !== "" && <Field label="How far do they get now?"><Select value={guess} onValueChange={(value) => { setGuess(value); setRun(undefined); }} placeholder="Say it before you see it"
            items={[...breach.moments.map((moment, i) => ({ value: String(i), label: i === 0 ? "It doesn't begin" : `It stops before ${i + 1}, ${moment.when}` })), { value: "all", label: "It goes the same way" }]} /></Field>}
          <Button disabled={choice === "" || guess === null} onClick={start} className="self-start"><Play /> Let it happen again</Button>
          <div aria-live="polite">
            {over && control && <Alert tone={control.stops === null ? "warning" : "success"} title={control.stops === null ? "It goes the same way" : control.stops === 0 ? "It doesn't begin" : `It stops before step ${control.stops + 1} of ${breach.moments.length}`}>{guess === (control.stops === null ? "all" : String(control.stops)) ? "You said so. " : "You expected something else. "}{control.because}</Alert>}
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="type-label">Where this comes from</h3>
            <ul className="flex flex-col gap-1">{breach.sources.map((source) => <li key={source.url}><a className="link type-body" href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul>
            <p className="type-small text-muted-foreground">The events are from these reports. What a change would have done is our judgement. <Badge>open to dispute</Badge></p>
          </div>
        </section>
      </div>
    </main>
  );
}
