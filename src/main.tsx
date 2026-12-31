import { Button, ButtonLink } from "@/components/ui/button.tsx";
import { CommandPalette } from "@/components/ui/command-palette.tsx";
import { Empty } from "@/components/ui/empty.tsx";
import { SiteHeader } from "@/components/ui/site-header.tsx";
import { ColorModeButton } from "@/components/ui/theme.tsx";
import { lazy, StrictMode, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { breaches } from "./content/breaches.ts";
import { labById, labs } from "./labs/index.ts";
import { go, usePath } from "./lib/router.ts";
import { Home } from "./pages/home.tsx";
import { LabPage, type Stage } from "./pages/lab.tsx";
import { LabsPage } from "./pages/labs.tsx";
import { Arrive, focusOn, Guard } from "./ui/guard.tsx";
import { Mark } from "./ui/text.tsx";
import "./styles.css";

const BreachesPage = lazy(() => import("./pages/breaches.tsx").then((file) => ({ default: file.BreachesPage })));
const BreachPage = lazy(() => import("./pages/breaches.tsx").then((file) => ({ default: file.BreachPage })));
const DrillsPage = lazy(() => import("./pages/drills.tsx").then((file) => ({ default: file.DrillsPage })));
const IncidentPage = lazy(() => import("./pages/incident.tsx").then((file) => ({ default: file.IncidentPage })));
const SiegePage = lazy(() => import("./pages/siege.tsx").then((file) => ({ default: file.SiegePage })));

const nav = [
  { label: "Labs", href: "#/labs" },
  { label: "Breaches", href: "#/breaches" },
  { label: "Incident", href: "#/incident" },
  { label: "Map", href: "#/map" },
  { label: "Drills", href: "#/drills" },
];
const search = [
  { label: "Pages", items: [{ label: "Start", href: "/" }, ...nav.map((one) => ({ ...one, href: one.href.slice(1) }))].map((one) => ({ label: one.label, onSelect: () => go(one.href) })) },
  { label: "Labs", items: labs.map((lab) => ({ label: lab.title, hint: lab.topic, keywords: [lab.id, lab.topic], onSelect: () => go(`/labs/${lab.id}`) })) },
  { label: "Breaches", items: breaches.map((one) => ({ label: one.name, hint: String(one.year), onSelect: () => go(`/breaches/${one.id}`) })) },
];

function route(path: string): { title: string; page: React.ReactNode; lab?: string } {
  const [, room = "", id = "", part = ""] = path.split("/");
  const lab = room === "labs" ? labById(id) : undefined;
  const breach = room === "breaches" ? breaches.find((one) => one.id === id) : undefined;
  if (path === "/") return { title: "", page: <Home /> };
  if (lab) return { title: lab.title, lab: lab.id, page: <LabPage lab={lab} stage={(["repair", "keep"].includes(part) ? part : "break") as Stage} /> };
  if (breach) return { title: breach.name, page: <BreachPage key={breach.id} breach={breach} /> };
  if (id === "") {
    if (room === "labs") return { title: "Labs", page: <LabsPage /> };
    if (room === "breaches") return { title: "Breaches", page: <BreachesPage /> };
    if (room === "incident") return { title: "Incident", page: <IncidentPage /> };
    if (room === "map") return { title: "Map", page: <SiegePage /> };
    if (room === "drills") return { title: "Drills", page: <DrillsPage /> };
  }
  return { title: "Not found", page: <main className="page py-20"><Empty title="There is no page here" description="The address may be old, or have a typing mistake in it." action={<ButtonLink href="#/">Go to the start</ButtonLink>} /></main> };
}

function App() {
  const path = usePath();
  const { title, page, lab } = route(path);
  useEffect(() => {
    document.title = title ? `${title} · Misbelief` : "Misbelief: learn security by finding out which belief was wrong";
  }, [title]);
  return (
    <>
      <Button variant="secondary" className="fixed start-4 top-4 z-50 not-focus:sr-only" onClick={() => focusOn(document.querySelector("main h1"), true)}>Skip to the content</Button>
      <SiteHeader brand={<span className="inline-flex items-center gap-2.5"><Mark /> Misbelief</span>} homeHref="#/" currentPath={`#${path}`} nav={nav} actions={<ColorModeButton />} />
      <Suspense fallback={<main className="page min-h-dvh" />}><Guard key={path} {...(lab ? { lab } : {})}>{page}</Guard><Arrive path={path} /></Suspense>
      <footer className="page type-small flex flex-wrap justify-between gap-x-10 gap-y-3 py-12 text-muted-foreground">
        <p className="measure">The systems here are pretend, and the mistakes are real. Attack only what is yours, or what you were asked to test.</p>
        <p><a className="link" href="https://github.com/enqop/misbelief">Source on GitHub</a>. Your progress stays in this browser.</p>
      </footer>
      <CommandPalette groups={search} placeholder="Search labs and breaches" />
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<StrictMode><App /></StrictMode>);
