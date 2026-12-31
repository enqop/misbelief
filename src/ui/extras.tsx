import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Slider } from "@/components/ui/slider.tsx";
import { Stat } from "@/components/ui/stat.tsx";
import { Eraser } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const W = 192;
const H = 108;
type Bits = Uint8Array<ArrayBuffer>;

/** Real AES in counter mode, from the browser. The same key and counter give the same stream. */
async function encrypt(key: CryptoKey, counter: Bits, data: Bits): Promise<Bits> {
  return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CTR", counter, length: 64 }, key, data));
}
function show(canvas: HTMLCanvasElement | null, bits: Bits) {
  const context = canvas?.getContext("2d");
  if (!context) return;
  const image = context.createImageData(W, H);
  bits.forEach((byte, i) => { image.data.set([byte, byte, byte, 255], i * 4); });
  context.putImageData(image, 0, 0);
}
function secret(): Bits {
  const canvas = new OffscreenCanvas(W, H);
  const context = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
  context.fillStyle = "white";
  context.fillRect(0, 0, W, H);
  context.fillStyle = "black";
  context.font = "bold 27px sans-serif";
  context.textAlign = "center";
  context.fillText("MEET AT", W / 2, 46);
  context.fillText("PIER 9", W / 2, 80);
  const { data } = context.getImageData(0, 0, W, H);
  return Uint8Array.from({ length: W * H }, (_, i) => data[i * 4] as number);
}
const Picture = ({ label, canvas, ...rest }: { label: string; canvas: React.RefObject<HTMLCanvasElement | null> } & React.ComponentProps<"canvas">) => (
  <figure className="flex min-w-0 flex-col gap-2">
    <canvas ref={canvas} width={W} height={H} aria-label={label} role="img" className="aspect-video w-full rounded-item outline outline-separator [image-rendering:pixelated]" {...rest} />
    <figcaption className="type-small text-muted-foreground">{label}</figcaption>
  </figure>
);

/** Two pictures, one key stream. Laid over each other, the encryption is gone. */
export function TwicePictures() {
  const mine = useRef<HTMLCanvasElement>(null);
  const a = useRef<HTMLCanvasElement>(null);
  const b = useRef<HTMLCanvasElement>(null);
  const both = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const key = useRef<Promise<CryptoKey>>(undefined);
  const [fresh, setFresh] = useState(false);

  const update = async () => {
    const context = mine.current?.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    const { data } = context.getImageData(0, 0, W, H);
    const drawn = Uint8Array.from({ length: W * H }, (_, i) => data[i * 4] as number);
    key.current ??= crypto.subtle.generateKey({ name: "AES-CTR", length: 128 }, false, ["encrypt"]);
    const one = new Uint8Array(16);
    const two = new Uint8Array(16);
    if (fresh) crypto.getRandomValues(two);
    const first = await encrypt(await key.current, one, drawn);
    const second = await encrypt(await key.current, two, secret());
    show(a.current, first);
    show(b.current, second);
    show(both.current, first.map((byte, i) => byte ^ (second[i] as number)));
  };
  const clear = () => {
    const context = mine.current?.getContext("2d");
    if (!context) return;
    context.fillStyle = "white";
    context.fillRect(0, 0, W, H);
  };
  const before = useRef<[number, number]>(undefined);
  const latest = useRef(update);
  latest.current = update;
  useEffect(() => { clear(); }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new nonce changes the pictures
  useEffect(() => { latest.current(); }, [fresh]);

  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const at: [number, number] = [((event.clientX - box.left) / box.width) * W, ((event.clientY - box.top) / box.height) * H];
    context.lineWidth = 8;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(...(before.current ?? at));
    context.lineTo(...at);
    context.stroke();
    before.current = at;
    latest.current();
  };
  return (
    <section className="flex flex-col gap-5">
      <div className="measure flex flex-col gap-2">
        <h2 className="type-heading">See it with your own drawing</h2>
        <p className="type-body text-muted-foreground">This is real AES from your browser. Draw something. Someone else encrypts a note with the same key. Each picture alone is noise. Lay the two over each other, and the noise is gone.</p>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Picture label="You draw here" canvas={mine} style={{ touchAction: "none", cursor: "crosshair" }}
          onPointerDown={(event) => { drawing.current = true; event.currentTarget.setPointerCapture(event.pointerId); draw(event); }}
          onPointerMove={draw} onPointerUp={() => { drawing.current = false; before.current = undefined; }} />
        <Picture label="Your drawing, encrypted" canvas={a} />
        <Picture label="Their note, encrypted" canvas={b} />
        <Picture label="Both, laid over each other" canvas={both} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => setFresh(!fresh)}>{fresh ? "Use the same nonce again" : "Give the note a nonce of its own"}</Button>
        <Button variant="ghost" onClick={() => { clear(); update(); }}><Eraser /> Clear my drawing</Button>
      </div>
    </section>
  );
}

/** Measures this computer, so that the numbers are the reader's own. */
export function HashSpeed() {
  const [rounds, setRounds] = useState(600_000);
  const [result, setResult] = useState<{ fast: number; slow: number }>();
  const [busy, setBusy] = useState(false);
  const measure = async () => {
    setBusy(true);
    const text = new TextEncoder().encode("sunshine1");
    const key = await crypto.subtle.importKey("raw", text, "PBKDF2", false, ["deriveBits"]);
    const derive = async (iterations: number) => {
      const start = performance.now();
      await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: crypto.getRandomValues(new Uint8Array(16)), iterations }, key, 256);
      return performance.now() - start;
    };
    await derive(1000);
    const slow = await derive(rounds);
    setResult({ fast: (rounds * 2) / slow * 1000, slow });
    setBusy(false);
  };
  const guesses = result ? 1000 / result.slow : 0;
  return (
    <section className="flex flex-col gap-5">
      <div className="measure flex flex-col gap-2">
        <h2 className="type-heading">Measure it on your own computer</h2>
        <p className="type-body text-muted-foreground">Your browser has a slow hash for passwords, PBKDF2. Choose the rounds and see what one sign-in costs you, and what it costs someone who has to guess.</p>
      </div>
      <div className="grid items-end gap-6 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Slider label="Rounds" value={rounds} onValueChange={setRounds} min={50_000} max={2_000_000} step={50_000} format={(value) => value.toLocaleString("en")} />
        <Button variant="outline" loading={busy} onClick={measure}>Measure</Button>
      </div>
      {result && (
        <div className="grid gap-8 sm:grid-cols-3">
          <Stat label="One sign-in" value={Math.round(result.slow).toLocaleString("en")} unit="ms" note="on this computer" />
          <Stat label="Guesses in one second" value={guesses < 10 ? guesses.toFixed(1) : Math.round(guesses).toLocaleString("en")} note="with these rounds, on one core" />
          <Stat label="With a plain SHA-256" value={Math.round(result.fast / 1000).toLocaleString("en")} unit="thousand" note="guesses in one second, on the same core" />
        </div>
      )}
    </section>
  );
}

/** Says out loud when a secure context is missing, instead of failing quietly. */
export function Extra({ lab }: { lab: string }) {
  if (lab !== "seal" && lab !== "passwords") return null;
  if (!globalThis.crypto?.subtle) return <Alert tone="warning" title="This part needs https or localhost, because browsers only offer encryption there." />;
  return lab === "seal" ? <TwicePictures /> : <HashSpeed />;
}
