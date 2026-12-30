import { Alert, Badge, Button, RadioGroup } from "@enqop/livery";
import { ArrowLeft, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { beliefById } from "../content/beliefs.ts";
import { type Breach, breaches } from "../content/breaches.ts";
import { save, useProgress } from "../lib/progress.ts";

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
                  {i < breach.moments.length - 1 && <span aria-hidden="true" className="absolute start-[0.40625rem] top-6 bottom-0 w-px bg-separator" />}
                  <span aria-hidden="true" className={`mt-1.5 size-3.5 shrink-0 rounded-full ${prevented ? "border-2 border-input" : run ? "bg-destructive" : "bg-foreground"}`} />
                  <div className={`flex flex-col gap-1 ${prevented ? "text-muted-foreground" : ""}`}>
                    <span className="type-small text-muted-foreground">{moment.when}{prevented && <strong> · doesn't happen</strong>}</span>
                    <p className={`type-body measure ${prevented ? "line-through decoration-muted-foreground/60" : ""}`}>{moment.text}</p>
                    {moment.belief && !prevented && <p className="type-small text-muted-foreground">“{beliefById[moment.belief].says}”</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          {over && (
            <div className="border-separator border-t pt-6"><h2 className="type-heading">What to keep</h2><p className="type-body measure mt-2">{breach.lesson}</p></div>
          )}
        </section>
        <section className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          <RadioGroup variant="card" label={<span className="type-heading">You may change one thing</span>} value={choice} onValueChange={(value) => { setChoice(value); setRun(undefined); }}
            items={breach.controls.map((one, i) => ({ value: String(i), label: one.name }))} />
          <Button disabled={choice === ""} onClick={start} className="self-start"><Play /> Let it happen again</Button>
          <div aria-live="polite">
            {over && control && <Alert tone={control.stops === null ? "warning" : "success"} title={control.stops === null ? "It goes the same way" : control.stops === 0 ? "It doesn't begin" : `It ends before "${breach.moments[control.stops]?.when.toLowerCase()}"`}>{control.because}</Alert>}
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
