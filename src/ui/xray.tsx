import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.tsx";
import { ArrowRight } from "lucide-react";
import type { MemoryCell, Step, TreeNode } from "../engine/types.ts";
import { hostileMask } from "../engine/taint.ts";
import { Marked } from "./text.tsx";

const Well = ({ children }: { children: React.ReactNode }) => (
  <pre className="code-text max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-item bg-muted px-4 py-3">{children}</pre>
);

function Branch({ node, mask, source }: { node: TreeNode; mask: boolean[]; source: string }) {
  let written = 0;
  let size = 0;
  for (let i = node.start; i < node.end; i++) if (source[i]?.trim()) { size++; if (mask[i]) written++; }
  // Most of its letters are the attacker's, so the node is theirs.
  const hostile = size > 0 && written / size > 0.5;
  return (
    <li>
      {node.unread
        ? <span className="code-text inline-block max-w-full break-words px-2 py-0.5"><del className="unread">{node.label}</del> <span className="type-small text-muted-foreground">never asked</span></span>
        : <span className={`code-text inline-block max-w-full break-words rounded-lg px-2 py-0.5 ${hostile ? "hostile" : "bg-muted"}`}>{hostile && <span className="sr-only">You wrote: </span>}{node.label}</span>}
      {node.children.length > 0 && <ul>{node.children.map((child, i) => <Branch key={i} node={child} mask={mask} source={source} />)}</ul>}
    </li>
  );
}

const REGIONS = ["bg-secondary", "bg-muted", "bg-info-soft", "bg-warning-soft", "bg-success-soft"];
function Memory({ cells }: { cells: MemoryCell[] }) {
  const regions = [...new Set(cells.map((cell) => cell.region))];
  const reads = cells.some((cell) => cell.read);
  const touched = cells.flatMap((cell, i) => ((reads ? cell.read : cell.written) ? [i] : []));
  const char = (byte: number) => (byte > 32 && byte < 127 ? String.fromCharCode(byte) : "·");
  return (
    <div className="flex flex-col gap-3">
      <p className="sr-only">{touched.length === 0 ? "Nothing was copied." : `Bytes ${touched[0]} to ${touched.at(-1)} were copied. They hold: ${touched.map((i) => char(cells[i]?.byte ?? 0)).join("")}`}</p>
      <div aria-hidden="true" className="grid grid-cols-8 gap-1 sm:grid-cols-16">
        {cells.map((cell, i) => (
          <span key={i} title={`${i}: ${cell.region}, ${cell.byte.toString(16).padStart(2, "0")}`}
            className={`code-text grid h-9 place-items-center rounded-md ${REGIONS[regions.indexOf(cell.region) % REGIONS.length]} ${cell.read || cell.written ? "outline-2 outline-destructive -outline-offset-2" : ""} ${cell.written ? "font-bold text-destructive-text" : ""}`}>
            {cell.byte > 32 && cell.byte < 127 ? char(cell.byte) : <span className="type-caption text-muted-foreground">{cell.byte.toString(16).padStart(2, "0")}</span>}
          </span>
        ))}
      </div>
      <ul className="type-caption flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
        {regions.map((region, i) => {
          const at = cells.findIndex((cell) => cell.region === region);
          return <li key={region} className="flex items-center gap-2"><span aria-hidden="true" className={`size-3 rounded ${REGIONS[i % REGIONS.length]} outline outline-separator`} />{at} to {at + cells.filter((cell) => cell.region === region).length - 1}: {region}</li>;
        })}
      </ul>
    </div>
  );
}

function Body({ step, inputs }: { step: Step; inputs: string[] }) {
  switch (step.kind) {
    case "text": return <Well><Marked text={step.text} inputs={inputs} unread={step.unread} /></Well>;
    case "tree": return <div className="tree overflow-x-auto"><ul className="!m-0 !border-0 !p-0 [&>li]:before:hidden"><Branch node={step.tree} mask={hostileMask(step.source, inputs)} source={step.source} /></ul></div>;
    case "memory": return <Memory cells={step.cells} />;
    case "hop": return (
      <div className="flex flex-col gap-2">
        <p className="type-small flex flex-wrap items-center gap-2 text-muted-foreground"><span className="break-all">{step.from}</span><ArrowRight aria-label="to" className="size-4 shrink-0" /><span className="break-all"><Marked text={step.to} inputs={inputs} /></span></p>
        <Well><Marked text={step.text} inputs={inputs} /></Well>
      </div>
    );
    case "rows": return step.rows.length === 0 ? <p className="type-small text-muted-foreground">No rows.</p> : (
      <Table label={step.title} stickyHeader containerClassName="max-h-80">
        <TableHeader><TableRow>{step.columns.map((column, i) => <TableHead key={i}><Marked text={column} inputs={inputs} /></TableHead>)}</TableRow></TableHeader>
        <TableBody>{step.rows.map((row, i) => <TableRow key={i}>{row.map((cell, j) => <TableCell key={j} className="code-text">{cell === null ? "–" : typeof cell === "boolean" ? (cell ? "yes" : "no") : typeof cell === "number" ? cell.toLocaleString("en") : typeof cell === "string" ? cell : JSON.stringify(cell)}</TableCell>)}</TableRow>)}</TableBody>
      </Table>
    );
    case "lanes": return (
      <ol className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${step.lanes.length}, minmax(0, 1fr))${step.state ? " auto" : ""}` }}>
        {[...step.lanes, ...(step.state ? [step.state] : [])].map((lane) => <li key={lane} className="type-label pb-1">{lane}</li>)}
        {step.moves.map((move, i) => (
          <li key={i} style={{ gridRow: i + 2 }} className="col-span-full grid grid-cols-subgrid items-center">
            <span className="code-text rounded-lg bg-muted px-3 py-1.5" style={{ gridColumn: move.lane + 1 }}><span className="me-2 text-muted-foreground">{i + 1}</span><span className="sr-only">{step.lanes[move.lane]}: </span>{move.text}</span>
            {move.state !== undefined && <span className={`code-text text-end tabular-nums ${move.state === step.moves[i - 1]?.state ? "text-muted-foreground" : "font-bold"}`} style={{ gridColumn: step.lanes.length + 1, gridRow: 1 }}><span className="sr-only">{step.state}: </span>{move.state}</span>}
          </li>
        ))}
      </ol>
    );
  }
}

/** What happened inside, one step after another. */
export function Xray({ steps, inputs, as: Title = "h3" }: { steps: Step[]; inputs: string[]; as?: "h2" | "h3" }) {
  return (
    <ol className="flex flex-col">
      {steps.map((step, i) => (
        <li key={i} className="relative flex gap-4 pb-7 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden="true" className="absolute start-[0.8125rem] top-8 bottom-1 w-px bg-separator" />}
          <span aria-hidden="true" className="type-caption mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-secondary font-bold">{i + 1}</span>
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 pt-0.5">
            <Title className="type-label">{step.title}</Title>
            <Body step={step} inputs={inputs} />
            {step.note && <p className="type-small text-muted-foreground">{step.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export const Legend = () => <p className="type-small text-muted-foreground"><mark className="hostile px-1">Marked like this</mark> is what you wrote, wherever it ends up.</p>;
