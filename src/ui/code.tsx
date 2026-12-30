import type { ReactNode } from "react";

const WORDS = new Set("function return if else for while of in const let var new throw try catch finally async await yield import from export default null true false undefined class extends typeof def with as raise not and or None True False func package range nil SELECT FROM WHERE AND OR UNION ORDER BY LIMIT INSERT INTO VALUES CREATE POLICY ON USING WITH CHECK ALTER TABLE ENABLE FORCE ROW LEVEL SECURITY CONFLICT DO NOTHING RETURNING int void char struct uses run on jobs steps permissions env FROM RUN COPY CMD WORKDIR data statement".split(" "));
const PATTERN = /(\/\/.*$|\/\*.*?\*\/|(?:^|(?<=\s))#(?!\w+\s+MAX).*$|--\s.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b[A-Za-z_]\w*\b)/g;

/** Quiet colours for code. Comments step back, texts get a colour, and words of the language are heavier. */
export function colour(line: string): ReactNode {
  const out: ReactNode[] = [];
  let at = 0;
  for (const match of line.matchAll(PATTERN)) {
    const [all, comment, text, word] = match;
    if (word && !WORDS.has(word)) continue;
    if (match.index > at) out.push(line.slice(at, match.index));
    out.push(<span key={match.index} className={comment ? "text-muted-foreground italic" : text ? "text-info-text" : "font-bold"}>{all}</span>);
    at = match.index + all.length;
  }
  out.push(line.slice(at));
  return out;
}
