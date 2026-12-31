import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Steps } from "@/components/ui/steps.tsx";
import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { useRef, useState } from "react";
import { beliefById } from "../content/beliefs.ts";
import { cheapest, defences, effortOf, type Place, places, type Route, rounds, THEATRE, type Way, ways, worth } from "../engine/siege.ts";
import { save, useProgress } from "../lib/progress.ts";
import { focusOn } from "../ui/guard.tsx";

const place = (id: string) => places.find((one) => one.id === id) as Place;
const WIDE = 118;
const TALL = 46;
/** A gentle curve from the right side of one place to the left side of the next, and its middle. */
function path(way: Way): { d: string; x: number; y: number } {
  const [a, b] = [place(way.from), place(way.to)];
  // This one goes around the shop and the assistant.
  if (way.id === "package") return { d: `M${a.x},${a.y + TALL / 2} C${a.x + 40},560 ${b.x - 210},520 ${b.x - WIDE / 2},${b.y}`, x: 228, y: 489 };
  const twins = ways.filter((one) => one.from === way.from && one.to === way.to);
  const shift = twins.length > 1 ? (twins.indexOf(way) - 0.5) * 22 : 0;
  if (Math.abs(a.x - b.x) < WIDE) return { d: `M${a.x},${a.y + TALL / 2} L${b.x},${b.y - TALL / 2}`, x: a.x, y: (a.y + b.y) / 2 };
  const [x1, x2] = [a.x + WIDE / 2, b.x - WIDE / 2];
  const middle = (x1 + x2) / 2;
  return { d: `M${x1},${a.y + shift} C${middle},${a.y + shift} ${middle},${b.y + shift} ${x2},${b.y + shift}`, x: middle + (twins.length > 1 ? (twins.indexOf(way) - 0.5) * 26 : 0), y: (a.y + b.y) / 2 + shift };
}

/** `held`: the attacker only thought about this way, and left. */
function Map({ bought, route, held }: { bought: string[]; route?: Route | undefined; held: boolean }) {
  const taken = new Set(route?.ways.map((way) => way.id));
  const reached = new Set(route && !held ? ["internet", ...route.ways.map((way) => way.to)] : []);
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 960 520" className="w-full min-w-[44rem]" role="img" aria-label={`A map of the company, with ${ways.length} ways between ${places.length} places. The ways are listed below.`}>
        {ways.map((way) => {
          const on = taken.has(way.id);
          const more = effortOf(way, bought) - way.effort;
          return <path key={way.id} d={path(way).d} fill="none" className={on ? (held ? "stroke-foreground" : "route stroke-destructive") : "stroke-input"} strokeWidth={on ? 4 : 1.5} strokeOpacity={on ? 1 : more >= 3 ? 0.35 : 0.8} strokeDasharray={on ? undefined : more >= 3 ? "2 6" : undefined}><title>{way.name}</title></path>;
        })}
        {ways.map((way) => {
          const { x, y } = path(way);
          const now = effortOf(way, bought);
          return (
            <g key={way.id} transform={`translate(${x} ${y})`}>
              <circle r={12} className={taken.has(way.id) && !held ? "fill-destructive" : "fill-background stroke-input"} />
              <text y={4.5} textAnchor="middle" className={`type-caption tabular-nums ${taken.has(way.id) && !held ? "fill-destructive-foreground font-bold" : now > way.effort ? "fill-foreground font-bold" : "fill-muted-foreground"}`}>{now}</text>
              <title>{way.name}</title>
            </g>
          );
        })}
        {places.map((one) => {
          const hit = reached.has(one.id);
          return (
            <g key={one.id} transform={`translate(${one.x - WIDE / 2} ${one.y - TALL / 2})`}>
              <rect width={WIDE} height={TALL} rx={one.id === "customers" || one.id === "internet" ? TALL / 2 : 14} className={hit ? "fill-destructive-soft stroke-destructive" : "fill-card stroke-input"} strokeWidth={hit ? 2 : 1} />
              <text x={WIDE / 2} y={TALL / 2 + 4.5} textAnchor="middle" className={`type-label ${hit ? "fill-destructive-text" : "fill-foreground"}`}>{one.name}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const names = (list: { name: string }[]) => list.map((one) => one.name).join(", ");
function Ending({ bought, held, onAgain }: { bought: string[]; held: boolean[]; onAgain: () => void }) {
  const kept = held.filter(Boolean).length;
  const { carries, idle } = worth(bought);
  const shows = idle.filter((one) => THEATRE.includes(one.id));
  const spare = idle.filter((one) => !THEATRE.includes(one.id));
  return (
    <div className="flex flex-col items-start gap-5 border-separator border-t pt-6">
      <h2 className="type-heading">{kept === 5 ? "Five years, and nobody got in" : kept === 0 ? "They got in every year" : `You kept them out in ${kept} of 5 years`}</h2>
      <ul className="flex flex-wrap gap-x-6 gap-y-2">{held.map((ok, i) => <li key={i} className="type-body flex items-center gap-2">{ok ? <Check aria-hidden="true" className="size-4 text-success-text" /> : <X aria-hidden="true" className="size-4 text-destructive-text" />}Year {i + 1}<span className="sr-only">: {ok ? "held" : "broken into"}</span></li>)}</ul>
      <dl className="measure flex flex-col gap-4">
        {carries.length > 0 && <div><dt className="type-label">What carried you in the end</dt><dd className="type-body">{names(carries)}. Take one away, and there is a cheaper way.</dd></div>}
        {shows.length > 0 && <div><dt className="type-label">What only looked good</dt><dd className="type-body">{names(shows)}. {shows.reduce((sum, one) => sum + one.price, 0)} coins, and the attacker didn't notice. Real companies buy these first, because they are easy to explain.</dd></div>}
        {spare.length > 0 && <div><dt className="type-label">What wasn't tested this time</dt><dd className="type-body">{names(spare)}. In the last year another way was cheaper anyway. That can change with the next thing you connect.</dd></div>}
      </dl>
      <p className="type-body measure">{kept === 5 ? "You looked for the weakest way each year, not for the best lock. That is the whole skill." : "Before you buy, look for the path with the lowest sum on the map. Only that one counts, and it moves each time you close one."}</p>
      <Button onClick={onAgain}><RotateCcw /> Play again</Button>
    </div>
  );
}

export function SiegePage() {
  const siege = useProgress().siege;
  const years = siege?.years ?? [];
  const [cart, setCart] = useState<string[]>([]);
  const [open, setLooking] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  const over = years.length === rounds.length;
  const looking = (open || over) && years.length > 0;
  const past = years.map((bought, i) => { const route = cheapest(bought); return { bought, route, held: route.effort > (rounds[i]?.strength ?? 0) }; });
  const last = past.at(-1);
  const bought = last?.bought ?? [];
  const year = looking ? years.length - 1 : years.length;
  const round = rounds[year] as (typeof rounds)[number];
  const price = (list: string[]) => defences.filter((one) => list.includes(one.id)).reduce((sum, one) => sum + one.price, 0);
  const purse = rounds.slice(0, year + 1).reduce((sum, one) => sum + one.budget, 0) - price(bought) - price(cart);

  const keep = (next: string[][]) => save((now) => {
    const score = next.filter((list, i) => cheapest(list).effort > (rounds[i]?.strength ?? 0)).length;
    return { ...now, siege: { ...now.siege, ...(next.length === rounds.length ? { best: Math.max(now.siege?.best ?? 0, score) } : {}), years: next } };
  });
  const show = () => requestAnimationFrame(() => focusOn(stage.current, true));
  const attack = () => { keep([...years, [...bought, ...cart]]); setCart([]); setLooking(true); show(); };
  const again = () => { keep([]); setCart([]); setLooking(false); show(); };
  const on = () => { setLooking(false); show(); };
  const from = (way: Way) => `${place(way.from).name} to ${place(way.to).name}`;

  return (
    <main className="page flex flex-col gap-12 py-12 lg:py-16">
      <header className="flex flex-col gap-4">
        <h1 className="type-title">Defend it for five years</h1>
        <p className="type-body measure text-muted-foreground">This is Harbor from above. An attacker starts on the internet and wants the customer data. The number on a way is what it costs them. They take the way with the lowest sum, and if they can pay it, they get in. Each year you can spend four coins, and what you don't spend stays.</p>
      </header>
      <Steps label="Years" current={year} items={rounds.map((one) => ({ label: `Year ${one.year}` }))} />
      <div ref={stage} tabIndex={-1} role="group" aria-label={looking ? `What happened in year ${round.year}` : `The map in year ${round.year}`} className="flex scroll-mt-24 flex-col gap-6">
        {looking && last && (
          <Alert tone={last.held ? "success" : "destructive"} title={last.held ? "They look around, and leave" : "They have the customer data"} action={over ? undefined : <Button size="sm" onClick={on}>Go to year {round.year + 1} <ArrowRight /></Button>}>
            {last.held ? `The cheapest way in would have cost them ${last.route.effort}. They had ${round.strength}.` : last.route.effort === round.strength ? `The cheapest way cost ${last.route.effort}, and they had exactly that.` : `The cheapest way cost ${last.route.effort}, and they had ${round.strength}.`}
          </Alert>
        )}
        <Map bought={[...bought, ...cart]} route={looking ? last?.route : undefined} held={last?.held ?? false} />
      </div>
      <div className="grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <section className="flex flex-col gap-6">
          {looking && last ? (
            <>
              <h2 className="type-heading">{last.held ? "The way they thought about" : "The way they took"}</h2>
              <ol className="flex flex-col gap-3">
                {last.route.ways.map((way) => <li key={way.id} className="flex flex-col gap-0.5"><span className="type-body font-semibold">{way.name}</span><span className="type-small text-muted-foreground">{from(way)}, costs {effortOf(way, last.bought)}. “{beliefById[way.belief].says}”</span></li>)}
              </ol>
              {over && <Ending bought={bought} held={past.map((one) => one.held)} onAgain={again} />}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-4"><h2 className="type-heading">What do you buy in year {round.year}?</h2><p className="type-label tabular-nums" aria-live="polite">{purse} {purse === 1 ? "coin" : "coins"} left</p></div>
              <ul className="grid grid-cols-1 gap-x-10 gap-y-5 sm:grid-cols-2">
                {defences.map((one) => {
                  const owned = bought.includes(one.id);
                  const inCart = cart.includes(one.id);
                  return <li key={one.id}><Checkbox checked={owned || inCart} disabled={owned || (!inCart && one.price > purse)} onCheckedChange={(checked) => setCart(checked ? [...cart, one.id] : cart.filter((id) => id !== one.id))} label={`${one.name}, ${one.price} ${one.price === 1 ? "coin" : "coins"}`} description={owned ? `${one.does} You have it.` : one.does} /></li>;
                })}
              </ul>
              <Button size="lg" className="self-start" onClick={attack}>Let the year pass</Button>
            </>
          )}
        </section>
        <aside className="flex flex-col gap-8">
          <div className="flex flex-col gap-1.5"><h2 className="type-heading">Who comes this year</h2><p className="type-body">{round.who}. They can spend {round.strength}, so the cheapest way has to cost {round.strength + 1} or more.</p></div>
          <div className="flex flex-col gap-3">
            <h2 className="type-heading">All ways in</h2>
            <ul className="flex flex-col gap-2">{ways.map((way) => { const now = effortOf(way, [...bought, ...cart]); return <li key={way.id} className="type-small flex justify-between gap-4"><span><strong>{way.name}</strong> <span className="text-muted-foreground">{from(way)}</span></span><span className="shrink-0 whitespace-nowrap tabular-nums">{now > way.effort ? <><span className="text-muted-foreground line-through"><span className="sr-only">was </span>{way.effort}</span>&ensp;<span className="sr-only">now </span>{now}</> : now}</span></li>; })}</ul>
          </div>
          {siege?.best !== undefined && <p className="type-small text-muted-foreground">Your best: {siege.best} of 5 years.</p>}
        </aside>
      </div>
    </main>
  );
}
