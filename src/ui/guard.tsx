import { Button, ButtonLink } from "@/components/ui/button.tsx";
import { Empty } from "@/components/ui/empty.tsx";
import { Component, type ReactNode, useEffect, useRef } from "react";
import { save } from "../lib/progress.ts";

/** Catches a page that fails to draw. What a learner wrote is saved, so a reload alone would fail again. */
export class Guard extends Component<{ children: ReactNode; lab?: string }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    if (!this.state.failed) return this.props.children;
    const { lab } = this.props;
    const restart = () => {
      if (lab) save((now) => { const { [lab]: _, ...code } = now.code; return { ...now, code }; });
      this.setState({ failed: false });
    };
    return (
      <main className="page py-20">
        <Empty title="This page stopped working" description={lab ? "It may be the code you wrote for this lab. Your progress is safe. You can go back to the code the lab began with." : "Your progress is safe."}
          action={<div className="flex flex-wrap justify-center gap-3"><Button onClick={restart}>{lab ? "Start this lab over" : "Try again"}</Button><ButtonLink variant="ghost" href="#/">Go to the start</ButtonLink></div>} />
      </main>
    );
  }
}

/** Moves the focus to the new page's heading, so that a screen reader and the keyboard start there. */
export function Arrive({ path }: { path: string }) {
  const first = useRef(true);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (first.current) { first.current = false; return; }
    void path;
    focusOn(document.querySelector<HTMLElement>("main [data-arrive], main h1"));
  }, [path]);
  return null;
}
export function focusOn(target: HTMLElement | null, show = false) {
  if (!target) return;
  if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  if (show) target.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
