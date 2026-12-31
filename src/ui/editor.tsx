import { useId, useRef } from "react";
import { colour } from "./code.tsx";

/** A small code editor: a text area with coloured text behind it. Tab indents. Escape, then Tab, leaves. */
export function Editor({ value, onChange, label, file }: { value: string; onChange: (value: string) => void; label: string; file: string }) {
  const help = useId();
  const leaving = useRef(false);
  const lines = value.split("\n");
  const same = "code-text col-start-1 row-start-1 whitespace-pre p-0 tab-2";
  return (
    <div className="surface editor overflow-hidden focus-within:outline-2 focus-within:outline-ring focus-within:outline-offset-2">
      <div className="flex items-baseline justify-between gap-4 border-separator border-b px-5 py-3">
        <span className="type-label">{file}</span>
        <span id={help} className="type-caption text-muted-foreground max-sm:hidden">Escape, then Tab, leaves the editor</span>
      </div>
      <div className="max-h-[34rem] overflow-auto py-4">
        <div className="flex w-max min-w-full">
          <div aria-hidden="true" className="code-text sticky start-0 z-1 select-none bg-card ps-5 pe-4 text-end text-muted-foreground">
            {lines.map((_, i) => <div key={i}>{i + 1}</div>)}
          </div>
          <div className="grid flex-1 pe-5">
            <pre aria-hidden="true" className={`${same} pointer-events-none`}>
              {lines.map((line, i) => <div key={i}>{line === "" ? " " : colour(line)}</div>)}
            </pre>
            <textarea
              aria-label={label}
              aria-describedby={help}
              className={`${same} resize-none overflow-hidden bg-transparent text-transparent caret-foreground`}
              value={value}
              rows={lines.length}
              wrap="off"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") { leaving.current = true; return; }
                if (event.key === "Tab" && !event.shiftKey && !leaving.current) {
                  event.preventDefault();
                  // Keeps the browser's own undo.
                  document.execCommand("insertText", false, "  ");
                }
                leaving.current = false;
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
