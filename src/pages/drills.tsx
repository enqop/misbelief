import { Alert } from "@/components/ui/alert.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button, ButtonLink } from "@/components/ui/button.tsx";
import { Meter } from "@/components/ui/meter.tsx";
import { ToggleGroup } from "@/components/ui/toggle-group.tsx";
import { ArrowRight, Check } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { beliefById } from "../content/beliefs.ts";
import { type Drill, drills } from "../content/drills.ts";
import { type Answer, answerDrill, type Progress, useProgress } from "../lib/progress.ts";
import { labs } from "../labs/index.ts";
import { colour } from "../ui/code.tsx";
import { focusOn } from "../ui/guard.tsx";

const SURE = [{ value: "0", label: "A guess", aim: "about half" }, { value: "1", label: "Fairly sure", aim: "about three of four" }, { value: "2", label: "Certain", aim: "nearly all" }];
/** Only the first try says something about knowing. After that you have read the answer. */
function firstTries(answers: Answer[]) {
  const seen = new Set<string>();
  return answers.filter((one) => !seen.has(one.drill) && seen.add(one.drill));
}
const when = (at: number) => {
  const minutes = Math.max(1, Math.round((at - Date.now()) / 60_000));
  return minutes < 90 ? `in ${minutes} ${minutes === 1 ? "minute" : "minutes"}` : minutes < 36 * 60 ? `in ${Math.round(minutes / 60)} hours` : `in ${Math.round(minutes / 1440)} days`;
};

/** What is due comes first, then what is new, in an order that mixes the beliefs. */
function choose(progress: Progress, not?: string, early = false): Drill | undefined {
  const now = Date.now();
  const mixed = drills.map((one, i) => ({ one, order: (i * 13) % drills.length })).sort((a, b) => a.order - b.order).map(({ one }) => one).filter((one) => one.id !== not);
  const due = mixed.filter((one) => (progress.boxes[one.id]?.due ?? Number.POSITIVE_INFINITY) <= now);
  return due[0] ?? mixed.find((one) => !progress.boxes[one.id]) ?? (early ? mixed.sort((a, b) => (progress.boxes[a.id]?.due ?? 0) - (progress.boxes[b.id]?.due ?? 0))[0] : undefined);
}

function Calibration({ answers: all }: { answers: Answer[] }) {
  const answers = firstTries(all);
  if (answers.length < 5) return <p className="type-body text-muted-foreground">After five answers you'll see here whether you are right as often as you think.</p>;
  return (
    <div className="flex flex-col gap-5">
      {SURE.map(({ value, label, aim }) => {
        const mine = answers.filter((one) => one.sure === Number(value));
        const right = mine.filter((one) => one.right).length;
        return mine.length > 0 && <Meter key={value} label={`${label}. Aim: ${aim} right`} value={right} max={mine.length} format={() => `${right} of ${mine.length}`} />;
      })}
      <p className="type-small text-muted-foreground">Someone who is certain and wrong is more dangerous than someone who asks. Only your first try at each one counts here.</p>
    </div>
  );
}

export function DrillsPage() {
  const progress = useProgress();
  const [drill, setDrill] = useState(() => choose(progress));
  const [line, setLine] = useState<number | null>();
  const [sure, setSure] = useState("");
  const [early, setEarly] = useState(false);
  const verdict = useRef<HTMLDivElement>(null);
  const [answered, setAnswered] = useState(false);
  const lines = useMemo(() => drill?.code.split("\n") ?? [], [drill]);
  const waiting = drills.filter((one) => !progress.boxes[one.id]).length;

  const next = (anyway = early) => {
    setEarly(anyway);
    setDrill(choose(progress, drill?.id, anyway));
    setLine(undefined); setSure(""); setAnswered(false);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => focusOn(document.querySelector("main h1")));
  };
  const side = (
    <aside className="flex flex-col gap-8">
      <div className="flex flex-col gap-4"><h2 className="type-heading">Do you know when you know?</h2><Calibration answers={progress.answers} /></div>
      <p className="type-small text-muted-foreground">{waiting} of {drills.length} are new to you. What you get wrong comes back in ten minutes, and what you know comes back in days, then weeks.</p>
    </aside>
  );
  const soon = Math.min(...Object.values(progress.boxes).map((one) => one.due));
  const missed = firstTries(progress.answers).filter((one) => !one.right).map((one) => one.belief);
  const often = (id: string) => missed.filter((one) => one === id).length;
  const [weak] = [...missed].sort((a, b) => often(b) - often(a));
  const weakest = weak && beliefById[weak];
  if (!drill) return (
    <main className="page grid grid-cols-1 gap-x-16 gap-y-12 py-12 lg:grid-cols-[minmax(0,1fr)_19rem] lg:py-16">
      <div className="flex flex-col gap-4"><h1 className="type-title">Nothing is due</h1><p className="type-body measure text-muted-foreground">You have read them all. They come back when you are about to forget them, the next one {when(soon)}.</p>
        {weakest && <p className="type-body measure">Most of what you missed was about “{weakest.says}” <a className="link" href={`#/labs/${labs.find((lab) => lab.belief === weakest.id)?.id}`}>Take a lab about it</a>.</p>}
        <div className="flex flex-wrap gap-3 pt-2"><ButtonLink href="#/labs">Go to the labs</ButtonLink><Button variant="ghost" onClick={() => next(true)}>Practise anyway</Button></div></div>
      {side}
    </main>
  );
  const right = line === drill.line || (typeof line === "number" && (drill.also?.includes(line) ?? false));
  const lab = labs.find((one) => one.belief === drill.belief);
  const certain = sure === "2";
  const submit = () => {
    setAnswered(true);
    answerDrill({ drill: drill.id, belief: drill.belief, right, sure: Number(sure), at: Date.now() });
    requestAnimationFrame(() => focusOn(verdict.current, (verdict.current?.getBoundingClientRect().bottom ?? 0) > innerHeight));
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
                  className={`code-text h-auto min-h-8 w-full pointer-coarse:min-h-11 justify-start gap-0 whitespace-pre rounded-none px-5 py-0 text-start font-normal disabled:!opacity-100 focus-visible:-outline-offset-2 ${guilty ? "bg-destructive-soft" : chosen ? (answered ? "bg-warning-soft" : "bg-hold-soft") : ""}`}>
                  <span aria-hidden="true" className={`w-9 shrink-0 select-none pe-4 text-end ${chosen || guilty ? "font-bold" : "text-muted-foreground"}`}>{number}</span>
                  <span>{colour(text)}{text === "" && " "}</span>{answered && chosen && <span className="ps-6 font-sans text-muted-foreground">you</span>}
                </Button>
              </li>
            );
          })}
        </ol>
        {answered ? (
          <div ref={verdict} tabIndex={-1} role="group" aria-label="Answer" className="flex flex-col items-start gap-5">
            <Alert tone={right ? "success" : "warning"} title={right ? (drill.line ? (line === drill.line ? "Yes, that line" : `Yes. We would point at line ${drill.line}, and yours is part of the same mistake`) : "Yes, it is fine") : drill.line ? (line === null ? `No, line ${drill.line} breaks` : `Not that one. Line ${drill.line} breaks`) : "This one is fine"}>{drill.because}</Alert>
            <p className="type-small text-muted-foreground">{!right && certain && "You were certain. That is the kind to remember, because nobody would have asked you twice. "}{right && sure === "0" && "A guess that was right. It comes back tomorrow, to see if it stays. "}It is about the belief “{beliefById[drill.belief].says}”{lab && <> <a className="link" href={`#/labs/${lab.id}`}>Do the lab</a></>}</p>
            <Button onClick={() => next()}>Next one <ArrowRight /></Button>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <Button variant={line === null ? "secondary" : "outline"} aria-pressed={line === null} className="self-start" onClick={() => setLine(null)}><Check /> It is fine</Button>
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div className="flex flex-col gap-2"><span className="type-label">How sure are you?</span><ToggleGroup label="How sure are you?" items={SURE} value={sure} onValueChange={setSure} /></div>
              <Button disabled={line === undefined || sure === ""} onClick={submit}>{line === undefined ? "Choose a line first" : sure === "" ? "Say how sure you are" : line ? `Line ${line} breaks` : "Approve it"}</Button>
            </div>
          </div>
        )}
      </div>
      {side}
    </main>
  );
}
