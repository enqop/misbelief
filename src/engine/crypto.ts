/** Real SHA-256 and HMAC, small enough to read. They are here because labs run without waiting and
 * without a network. Never use code like this in a product: use the crypto your platform ships. */
export const bytes = (text: string) => new TextEncoder().encode(text);
export const toText = (data: Uint8Array) => new TextDecoder().decode(data);
export const hex = (data: Uint8Array) => Array.from(data, (byte) => byte.toString(16).padStart(2, "0")).join("");

const PRIMES: number[] = [];
for (let n = 2; PRIMES.length < 64; n++) if (PRIMES.every((prime) => n % prime !== 0)) PRIMES.push(n);
const part = (root: number) => ((root - Math.floor(root)) * 2 ** 32) | 0;
const K = PRIMES.map((prime) => part(Math.cbrt(prime)));
const H = PRIMES.slice(0, 8).map((prime) => part(Math.sqrt(prime)));

export function sha256(input: Uint8Array | string): Uint8Array {
  const data = typeof input === "string" ? bytes(input) : input;
  const padded = new Uint8Array(((data.length + 8) >> 6 << 6) + 64);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((data.length * 8) / 2 ** 32));
  view.setUint32(padded.length - 4, (data.length * 8) >>> 0);
  const state = Int32Array.from(H);
  const w = new Int32Array(64);
  const turn = (x: number, by: number) => (x >>> by) | (x << (32 - by));
  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15] as number;
      const b = w[i - 2] as number;
      w[i] = ((w[i - 16] as number) + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + (w[i - 7] as number) + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, h] = state as unknown as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const one = (h + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + (K[i] as number) + (w[i] as number)) | 0;
      const two = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + one) | 0, c, b, a, (one + two) | 0];
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => { state[i] = ((state[i] as number) + value) | 0; });
  }
  const out = new Uint8Array(32);
  const result = new DataView(out.buffer);
  state.forEach((value, i) => { result.setInt32(i * 4, value); });
  return out;
}

export function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((size, one) => size + one.length, 0));
  let at = 0;
  for (const one of parts) { out.set(one, at); at += one.length; }
  return out;
}

export function hmac(key: Uint8Array | string, message: Uint8Array | string): Uint8Array {
  let k = typeof key === "string" ? bytes(key) : key;
  if (k.length > 64) k = sha256(k);
  const block = new Uint8Array(64);
  block.set(k);
  const m = typeof message === "string" ? bytes(message) : message;
  return sha256(join(block.map((b) => b ^ 0x5c), sha256(join(block.map((b) => b ^ 0x36), m))));
}

/** A stream of key bytes from a key and a nonce: HMAC in counter mode. The same two always give the same stream. */
export function stream(key: string, nonce: string, length: number): Uint8Array {
  const blocks: Uint8Array[] = [];
  for (let i = 0; i * 32 < length; i++) blocks.push(hmac(key, `${nonce}|${i}`));
  return join(...blocks).slice(0, length);
}
export const xor = (a: Uint8Array, b: Uint8Array) => a.slice(0, Math.min(a.length, b.length)).map((byte, i) => byte ^ (b[i] as number));

export function sameBytes(a: string, b: string): boolean {
  let different = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return different === 0;
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export function toBase64Url(input: Uint8Array | string): string {
  const data = typeof input === "string" ? bytes(input) : input;
  let out = "";
  for (let i = 0; i < data.length; i += 3) {
    const three = ((data[i] as number) << 16) | ((data[i + 1] ?? 0) << 8) | (data[i + 2] ?? 0);
    const chars = [three >> 18, (three >> 12) & 63, (three >> 6) & 63, three & 63].map((n) => ALPHABET[n]);
    out += chars.slice(0, Math.min(4, data.length - i + 1)).join("");
  }
  return out;
}
export function fromBase64Url(input: string): string {
  const out: number[] = [];
  let buffer = 0;
  let size = 0;
  for (const char of input.replace(/=+$/, "")) {
    const value = ALPHABET.indexOf(char);
    if (value < 0) throw new Error("This is not base64url");
    buffer = (buffer << 6) | value;
    size += 6;
    if (size >= 8) { size -= 8; out.push((buffer >> size) & 255); buffer &= (1 << size) - 1; }
  }
  return toText(Uint8Array.from(out));
}
