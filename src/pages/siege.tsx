import { Alert, Button, Checkbox, Steps } from "@enqop/livery";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useState } from "react";
import { beliefById } from "../content/beliefs.ts";
import { cheapest, defences, effortOf, type Place, places, type Route, rounds, type Way, ways } from "../engine/siege.ts";
import { save, useProgress } from "../lib/progress.ts";

const place = (id: string) => places.find((one) => one.id === id) as Place;
const WIDE = 118;
const TALL = 46;
/** A gentle curve from the right side of one place to the left side of the next. */
function path(way: Way) {
  const [a, b] = [place(way.from), place(way.to)];
  const twins = ways.filter((one) => one.from === way.from && one.to === way.to);
  const shift = twins.length > 1 ? (twins.indexOf(way) - 0.5) * 22 : 0;
  if (Math.abs(a.x - b.x) < WIDE) return `M${a.x},${a.y + TALL / 2} L${b.x},${b.y - TALL / 2}`;
  const [x1, x2] = [a.x + WIDE / 2, b.x - WIDE / 2];
  const middle = (x1 + x2) / 2;
  return `M${x1},${a.y + shift} C${middle},${a.y + shift} ${middle},${b.y + shift} ${x2},${b.y + shift}`;
}

function Map({ bought, route }: { bought: string[]; route?: Route }) {
  const taken = new Set(route?.ways.map((way) => way.id));
  const reached = new Set(["internet", ...(route?.ways.map((way) => way.to) ?? [])]);
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 960 500" className="w-full min-w-[44rem]" role="img" aria-label={`A map of the company, with ${ways.length} ways between ${places.length} places. The ways are listed below.`}>
        {ways.map((way) => {
          const more = effortOf(way, bought) - way.effort;
          return <path key={way.id} d={path(way)} fill="none" className={taken.has(way.id) ? "route stroke-destructive" : "stroke-input"} strokeWidth={taken.has(way.id) ? 4 : 1.5} strokeOpacity={taken.has(way.id) ? 1 : more >= 3 ? 0.3 : 0.8} strokeDasharray={taken.has(way.id) ? undefined : more >= 3 ? "2 6" : undefined}><title>{way.name}</title></path>;
        })}
        {places.map((one) => {
          const hit = route && reached.has(one.id);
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

interface Year { bought: string[]; route: Route; held: boolean }

export function SiegePage() {
  const best = useProgress().siege?.best;
  const [year, setYear] = useState(0);
  const [bought, setBought] = useState<string[]>([]);
  const [cart, setCart] = useState<string[]>([]);
  const [saved, setSaved] = useState(0);
  const [past, setPast] = useState<Year[]>([]);
  const [looking, setLooking] = useState(false);

  const round = rounds[Math.min(year, rounds.length - 1)] as (typeof rounds)[number];
  const spent = defences.filter((one) => cart.includes(one.id)).reduce((sum, one) => sum + one.price, 0);
  const purse = saved + round.budget - spent;
  const last = past.at(-1);
  const over = past.length === rounds.length;
  const held = past.filter((one) => one.held).length;

  const attack = () => {
    const all = [...bought, ...cart];
    const route = cheapest(all);
    const next = [...past, { bought: all, route, held: route.effort > round.strength }];
    setBought(all);
    setCart([]);
    setSaved(purse);
    setPast(next);
    setLooking(true);
    if (next.length === rounds.length) {
      const score = next.filter((one) => one.held).length;
      save((now) => ({ ...now, siege: { best: Math.max(now.siege?.best ?? 0, score) } }));
    }
  };
  const again = () => { setYear(0); setBought([]); setCart([]); setSaved(0); setPast([]); setLooking(false); };
  const from = (way: Way) => `${place(way.from).name} to ${place(way.to).name}`;

  return (
    <main className="page flex flex-col gap-12 py-12 lg:py-16">
      <header className="flex flex-col gap-4">
        <h1 className="type-title">Defend it for five years</h1>
        <p className="type-body measure text-muted-foreground">This is Harbor from above. An attacker starts on the internet and wants the customer data. They don't choose the most elegant way, but the cheapest one that is left. Each year you can spend four coins, and what you don't spend stays.</p>
      </header>
      <Steps label="Years" current={Math.min(past.length, rounds.length - 1)} items={rounds.map((one) => ({ label: `Year ${one.year}` }))} />
      <Map bought={[...bought, ...cart]} route={looking && last ? last.route : undefined} />
      <div className="grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <section className="flex flex-col gap-6">
          {looking && last ? (
            <div className="flex flex-col gap-5" aria-live="polite">
              <Alert tone={last.held ? "success" : "destructive"} title={last.held ? "They look around, and leave" : "They have the customer data"}>
                {last.held ? `The cheapest way in would have cost them ${last.route.effort}. They had ${round.strength}.` : `The cheapest way cost ${last.route.effort}, and they had ${round.strength}.`}
              </Alert>
              <h2 className="type-heading">{last.held ? "The way they thought about" : "The way they took"}</h2>
              <ol className="flex flex-col gap-3">
                {last.route.ways.map((way) => <li key={way.id} className="flex flex-col gap-0.5"><span className="type-body font-semibold">{way.name}</span><span className="type-small text-muted-foreground">{from(way)}, effort {effortOf(way, last.bought)}. “{beliefById[way.belief].says}”</span></li>)}
              </ol>
              {over ? (
                <div className="flex flex-col items-start gap-4 border-separator border-t pt-6">
                  <h2 className="type-heading">{held === 5 ? "Five years, and nobody got in" : `You kept them out in ${held} of 5 years`}</h2>
                  <p className="type-body measure">Look at what you bought last. Early on, one good lock helps. Later only the weakest way counts, and it is always the one you didn't think about. Three things on the list cost money and moved almost nothing. Real companies buy them first, because they are easy to explain.</p>
                  <Button onClick={again}><RotateCcw /> Play again</Button>
                </div>
              ) : <Button className="self-start" onClick={() => { setYear(year + 1); setLooking(false); }}>Go to year {round.year + 1} <ArrowRight /></Button>}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-4"><h2 className="type-heading">What do you buy in year {round.year}?</h2><p className="type-label tabular-nums" aria-live="polite">{purse} {purse === 1 ? "coin" : "coins"} left</p></div>
              <ul className="grid grid-cols-1 gap-x-10 gap-y-5 sm:grid-cols-2">
                {defences.map((one) => {
                  const owned = bought.includes(one.id);
                  const inCart = cart.includes(one.id);
                  return <li key={one.id}><Checkbox checked={owned || inCart} disabled={owned || (!inCart && one.price > purse)} onCheckedChange={(checked) => setCart(checked ? [...cart, one.id] : cart.filter((id) => id !== one.id))} label={`${one.name}, ${one.price}`} description={owned ? `${one.does} You have it.` : one.does} /></li>;
                })}
              </ul>
              <Button size="lg" className="self-start" onClick={attack}>Let the year pass</Button>
            </>
          )}
        </section>
        <aside className="flex flex-col gap-8">
          <div className="flex flex-col gap-1.5"><h2 className="type-heading">Who comes this year</h2><p className="type-body">{round.who}. They will spend up to {round.strength}.</p></div>
          <div className="flex flex-col gap-3">
            <h2 className="type-heading">All ways in</h2>
            <ul className="flex flex-col gap-2">{ways.map((way) => { const now = effortOf(way, [...bought, ...cart]); return <li key={way.id} className="type-small flex justify-between gap-4"><span><strong>{way.name}</strong> <span className="text-muted-foreground">{from(way)}</span></span><span className="shrink-0 whitespace-nowrap tabular-nums">{now > way.effort ? <><span className="text-muted-foreground line-through">{way.effort}</span>&ensp;{now}</> : now}</span></li>; })}</ul>
          </div>
          {best !== undefined && <p className="type-small text-muted-foreground">Your best: {best} of 5 years.</p>}
        </aside>
      </div>
    </main>
  );
}
