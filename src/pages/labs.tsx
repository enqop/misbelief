import { Badge } from "@/components/ui/badge.tsx";
import { Meter } from "@/components/ui/meter.tsx";
import { beliefs } from "../content/beliefs.ts";
import { labs } from "../labs/index.ts";
import { useProgress } from "../lib/progress.ts";

export function LabsPage() {
  const progress = useProgress();
  const next = labs.find((lab) => !progress.labs[lab.id]?.repaired);
  const done = labs.filter((lab) => progress.labs[lab.id]?.repaired).length;
  return (
    <main className="page flex flex-col gap-14 py-12 lg:py-16">
      <header className="grid grid-cols-1 items-end gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-4">
          <h1 className="type-title">Labs</h1>
          <p className="type-body measure text-muted-foreground">Each one is a small system that really runs, here in your browser. Break it, repair it, and take the idea with you. The order builds up, but nothing is locked.</p>
        </div>
        <Meter label="Repaired" value={done} max={labs.length} format={(value) => `${value} of ${labs.length}`} />
      </header>
      <ol className="flex flex-col">
        {beliefs.map((belief) => (
          <li key={belief.id} className="grid grid-cols-1 gap-x-16 gap-y-5 border-separator border-t py-8 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <div className="flex flex-col gap-1.5"><h2 className="type-heading">“{belief.says}”</h2><p className="type-small text-muted-foreground">{belief.about}</p></div>
            <ul className="flex flex-col gap-5">
              {labs.filter((lab) => lab.belief === belief.id).map((lab) => {
                const mine = progress.labs[lab.id];
                return (
                  <li key={lab.id} className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
                    <div className="flex flex-col gap-0.5"><a className="link type-subheading" href={`#/labs/${lab.id}`}>{lab.title}</a><span className="type-body text-muted-foreground">{lab.topic}</span></div>
                    <span className="flex items-center gap-3">{lab === next && <Badge tone="info">{done === 0 ? "Start here" : "Go on here"}</Badge>}{mine?.repaired ? <Badge tone="success">Repaired</Badge> : mine?.broken ? <Badge tone="warning">Broken, not repaired</Badge> : null}<span className="type-small text-muted-foreground tabular-nums">{lab.minutes} min</span></span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </main>
  );
}
