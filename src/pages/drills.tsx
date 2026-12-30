import { Alert, Badge, Button, Meter, ToggleGroup } from "@enqop/livery";
import { ArrowRight, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { beliefById } from "../content/beliefs.ts";
import { type Drill, drills } from "../content/drills.ts";
import { type Answer, answerDrill, type Progress, useProgress } from "../lib/progress.ts";
import { colour } from "../ui/code.tsx";

const SURE = [{ value: "0", label: "A guess" }, { value: "1", label: "Fairly sure" }, { value: "2", label: "Certain" }];

/** What is due comes first, then what is new, in an order that mixes the beliefs. */
function choose(progress: Progress, not?: string): Drill | undefined {
  const now = Date.now();
  const mixed = drills.map((one, i) => ({ one, order: (i * 13) % drills.length })).sort((a, b) => a.order - b.order).map(({ one }) => one).filter((one) => one.id !== not);
  const due = mixed.filter((one) => (progress.boxes[one.id]?.due ?? Number.POSITIVE_INFINITY) <= now);
  return due[0] ?? mixed.find((one) => !progress.boxes[one.id]);
}

function Calibration({ answers }: { answers: Answer[] }) {
  if (answers.length < 5) return <p className="type-body text-muted-foreground">After five answers you'll see here whether you are right as often as you think.</p>;
  return (
    <div className="flex flex-col gap-5">
      {SURE.map(({ value, label }) => {
        const mine = answers.filter((one) => one.sure === Number(value));
        const right = mine.filter((one) => one.right).length;
        return mine.length > 0 && <Meter key={value} label={`${label}, right`} value={right} max={mine.length} format={() => `${right} of ${mine.length}`} />;
      })}
      <p className="type-small text-muted-foreground">Someone who is certain and wrong is more dangerous than someone who asks. "Certain" should be close to full.</p>
    </div>
  );
}

export function DrillsPage() {
  const progress = useProgress();
  const [drill, setDrill] = useState(() => choose(progress));
  const [line, setLine] = useState<number | null>();
  const [sure, setSure] = useState("1");
  const [answered, setAnswered] = useState(false);
  const lines = useMemo(() => drill?.code.split("\n") ?? [], [drill]);
  const waiting = drills.filter((one) => !progress.boxes[one.id]).length;

  const next = () => { setDrill(choose(progress, drill?.id)); setLine(undefined); setSure("1"); setAnswered(false); window.scrollTo({ top: 0 }); };
  const side = (
    <aside className="flex flex-col gap-8">
      <div className="flex flex-col gap-4"><h2 className="type-heading">Do you know when you know?</h2><Calibration answers={progress.answers} /></div>
      <p className="type-small text-muted-foreground">{waiting} of {drills.length} are new to you. What you get wrong comes back in ten minutes, and what you know comes back in days, then weeks.</p>
    </aside>
  );
  if (!drill) return (
    <main className="page grid grid-cols-1 gap-x-16 gap-y-12 py-12 lg:grid-cols-[minmax(0,1fr)_19rem] lg:py-16">
      <div className="flex flex-col gap-4"><h1 className="type-title">Nothing is due</h1><p className="type-body measure text-muted-foreground">You have read them all. They come back when you are about to forget them. Until then, <a className="link" href="#/labs">take a lab</a>.</p></div>
      {side}
    </main>
  );
  const right = line === drill.line;
  const submit = () => {
    setAnswered(true);
    answerDrill({ drill: drill.id, belief: drill.belief, right, sure: Number(sure), at: Date.now() });
  };
  return (
    <main className="page grid grid-cols-1 gap-x-16 gap-y-12 py-12 lg:grid-cols-[minmax(0,1fr)_19rem] lg:py-16">
      <div className="flex min-w-0 flex-col gap-7">
        <header className="flex flex-col gap-3">
          <h1 className="type-title">Would you approve this?</h1>
          <p className="type-body measure text-muted-foreground">Press the line where it breaks, or say that it is fine. About half of them are.</p>
        </header>
        <div className="flex flex-wrap items-center gap-3"><Badge>{drill.lang}</Badge><p className="type-body">{drill.about}</p></div>
        <ol className="surface overflow-x-auto py-3" aria-label="Code">
          {lines.map((text, i) => {
            const number = i + 1;
            const chosen = line === number;
            const guilty = answered && drill.line === number;
            return (
              <li key={i} className="w-max min-w-full">
                <Button variant="ghost" disabled={answered || text.trim() === ""} aria-pressed={chosen} aria-label={`Line ${number}: ${text.trim() || "empty"}`} onClick={() => setLine(number)}
                  className={`code-text h-auto w-full justify-start gap-0 whitespace-pre rounded-none px-5 py-0 text-start font-normal disabled:!opacity-100 focus-visible:-outline-offset-2 ${guilty ? "bg-destructive-soft" : chosen ? "bg-hold-soft" : ""}`}>
                  <span aria-hidden="true" className={`w-9 shrink-0 select-none pe-4 text-end ${chosen || guilty ? "font-bold" : "text-muted-foreground"}`}>{number}</span>
                  <span>{colour(text)}{text === "" && " "}</span>
                </Button>
              </li>
            );
          })}
        </ol>
        {answered ? (
          <div className="flex flex-col items-start gap-5" aria-live="polite">
            <Alert tone={right ? "success" : "warning"} title={right ? (drill.line ? "Yes, that line" : "Yes, it is fine") : drill.line ? (line === null ? `No, line ${drill.line} breaks` : `Not that one. Line ${drill.line} breaks`) : "This one is fine"}>{drill.because}</Alert>
            <p className="type-small text-muted-foreground">It is about the belief “{beliefById[drill.belief].says}”</p>
            <Button onClick={next}>Next one <ArrowRight /></Button>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <Button variant={line === null ? "secondary" : "outline"} aria-pressed={line === null} className="self-start" onClick={() => setLine(null)}><Check /> It is fine</Button>
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div className="flex flex-col gap-2"><span className="type-label">How sure are you?</span><ToggleGroup label="How sure are you?" items={SURE} value={sure} onValueChange={setSure} /></div>
              <Button disabled={line === undefined} onClick={submit}>{line ? `Line ${line} breaks` : line === null ? "Approve it" : "Choose first"}</Button>
            </div>
          </div>
        )}
      </div>
      {side}
    </main>
  );
}
