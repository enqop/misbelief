import { Button } from "@/components/ui/button.tsx";
import { Combobox } from "@/components/ui/combobox.tsx";
import { Field } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import { RadioGroup } from "@/components/ui/radio-group.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { ToggleGroup } from "@/components/ui/toggle-group.tsx";
import { RotateCcw } from "lucide-react";
import type { Input as Values, Lab } from "../engine/types.ts";

/** The form through which the attacker reaches the system. */
export function Fields({ lab, input, onChange }: { lab: Lab; input: Values; onChange: (input: Values) => void }) {
  const set = (name: string) => (value: string | null) => onChange({ ...input, [name]: value ?? "" });
  return (
    <div className="flex flex-col gap-5">
      {lab.fields.map((field) => {
        const value = input[field.name] ?? "";
        const options = field.options ?? [];
        if (field.kind === "order") return (
          <div key={field.name} role="group" aria-label={field.label} className="flex flex-col gap-2.5">
            <span className="type-label">{field.label}</span>
            <output aria-label="Order so far" className="code-text flex min-h-10 flex-wrap items-center gap-1.5 rounded-item bg-muted p-2">
              {value === "" ? <span className="px-2 text-muted-foreground">Nobody yet</span> : [...value].map((letter, i) => <span key={i} className={`grid size-7 place-items-center rounded-lg font-bold ${letter === "A" ? "bg-card" : "bg-primary text-primary-foreground"}`}>{letter}</span>)}
            </output>
            <div className="flex flex-wrap gap-2">
              {options.map((option) => <Button key={option.value} variant="outline" onClick={() => set(field.name)((value + option.value).slice(0, 14))}>{option.label} takes a step</Button>)}
              <Button variant="ghost" onClick={() => set(field.name)("")}><RotateCcw /> Start over</Button>
            </div>
          </div>
        );
        if (field.kind === "choice" && options.length <= 3 && options.every((option) => option.label.length < 12))
          return <div key={field.name} className="flex flex-col gap-2"><span className="type-label">{field.label}</span><ToggleGroup label={field.label} items={options} value={value} onValueChange={set(field.name)} className="self-start" /></div>;
        if (field.kind === "choice" && options.length <= 5) return <RadioGroup key={field.name} label={field.label} items={options} value={value} onValueChange={set(field.name)} />;
        if (field.kind === "choice") return <Field key={field.name} label={field.label}><Combobox items={options} value={value} onValueChange={set(field.name)} /></Field>;
        const plain = { value, spellCheck: false, autoComplete: "off", autoCapitalize: "off", className: "font-mono" } as const;
        return (
          <Field key={field.name} label={field.label}>
            {field.kind === "area" ? <Textarea {...plain} onChange={(event) => set(field.name)(event.target.value)} /> : <Input {...plain} onChange={(event) => set(field.name)(event.target.value)} />}
          </Field>
        );
      })}
    </div>
  );
}
