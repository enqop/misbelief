/** Matching pieces takes much longer with each letter, and nobody reads a mark in a text this long. */
const LONGEST = 1000;

/** Finds the bytes in `text` that came from an attacker.
 *
 * The learner's code is ordinary JavaScript, so strings don't remember where they came from.
 * We look for each input in the text instead. If the code changed it on the way (escaped it, cut it),
 * we match the pieces that are left, in order. This is a drawing aid. No verdict depends on it.
 */
export interface Piece { text: string; hostile: boolean }

export function hostileMask(text: string, inputs: string[]): boolean[] {
  const mask = new Array<boolean>(text.length).fill(false);
  const sorted = inputs.filter((input) => input.trim() !== "").sort((a, b) => b.length - a.length);
  for (const input of sorted) {
    let at = text.indexOf(input);
    if (at >= 0) {
      while (at >= 0) {
        mask.fill(true, at, at + input.length);
        at = text.indexOf(input, at + input.length);
      }
    } else if (input.length > 3 && input.length <= LONGEST) markPieces(text, input, mask);
  }
  return mask;
}

function markPieces(text: string, input: string, mask: boolean[]) {
  let from = 0;
  let rest = input;
  const pieces: [number, number][] = [];
  while (rest.length > 0) {
    let size = Math.min(rest.length, text.length - from);
    let found = -1;
    const least = pieces.length > 0 ? Math.min(3, rest.length) : 3;
    while (size >= least) {
      found = text.indexOf(rest.slice(0, size), from);
      if (found >= 0) break;
      size--;
    }
    if (found < 0 || size < 1) {
      rest = rest.slice(1);
      continue;
    }
    pieces.push([found, found + size]);
    from = found + size;
    rest = rest.slice(size);
  }
  // A few letters in common are an accident. Half of the input is not.
  const total = pieces.reduce((sum, [start, end]) => sum + end - start, 0);
  if (total * 2 >= input.length) for (const [start, end] of pieces) mask.fill(true, start, end);
}

export function split(text: string, mask: boolean[]): Piece[] {
  const pieces: Piece[] = [];
  for (let i = 0; i < text.length; i++) {
    const hostile = mask[i] ?? false;
    const last = pieces.at(-1);
    if (last && last.hostile === hostile) last.text += text[i];
    else pieces.push({ text: text[i] ?? "", hostile });
  }
  return pieces;
}
