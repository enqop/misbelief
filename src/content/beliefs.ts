import type { BeliefId } from "../engine/types.ts";

export interface Belief { id: BeliefId; says: string; truth: string; about: string; cwes: number[] }

/** Nine sentences that people say, and that breaches begin with. The CWE numbers tie them to the
 * catalogue of known exploited vulnerabilities. A CWE that fits several beliefs, or none, stays out. */
export const beliefs: Belief[] = [
  {
    id: "data", says: "It's only data.", truth: "Data turns into instructions wherever two of them share one text.",
    about: "Injection, cross-site scripting, unsafe files, prompt injection",
    cwes: [22, 23, 24, 35, 36, 73, 74, 75, 77, 78, 79, 80, 88, 89, 90, 91, 93, 94, 95, 96, 98, 116, 134, 138, 158, 434, 470, 502, 611, 643, 917, 1236, 1321, 1336],
  },
  {
    id: "identity", says: "It came from them.", truth: "A request can say anything. Only proof ties it to someone.",
    about: "Sign-in, sessions, tokens, certificates, forged requests",
    cwes: [287, 288, 289, 290, 294, 295, 303, 304, 305, 306, 307, 345, 346, 347, 352, 384, 420, 521, 565, 613, 640, 798, 1390, 1391, 1392],
  },
  {
    id: "permission", says: "They're signed in, so it's fine.", truth: "Who you are and what you may do are two questions.",
    about: "Access control, cloud roles, least privilege",
    cwes: [250, 264, 266, 267, 268, 269, 270, 272, 274, 276, 280, 281, 282, 284, 285, 425, 639, 648, 732, 862, 863, 915, 1220],
  },
  {
    id: "inside", says: "Nobody can reach it from outside.", truth: "Someone inside can be sent. A network is not a proof.",
    about: "Server-side requests, cloud metadata, flat networks",
    cwes: [441, 444, 552, 610, 668, 749, 918, 1188, 1327],
  },
  {
    id: "timing", says: "Nothing changes in between.", truth: "Between the check and the use there is a gap, and someone lives in it.",
    about: "Race conditions, double spending, swapped files",
    cwes: [59, 61, 362, 363, 364, 366, 367, 662, 667],
  },
  {
    id: "secrecy", says: "It's encrypted, so it's safe.", truth: "Encryption answers one question. Attackers ask the others.",
    about: "Password storage, nonces, integrity, keys",
    cwes: [256, 257, 260, 261, 311, 312, 319, 321, 326, 327, 328, 329, 330, 331, 335, 338, 353, 354, 522, 759, 760, 916],
  },
  {
    id: "supply", says: "We know what we're running.", truth: "You run what others wrote, built by machines that strangers can talk to.",
    about: "Packages, build servers, updates, hidden code",
    cwes: [426, 427, 428, 494, 506, 507, 509, 510, 829, 830, 912, 1104, 1357, 1395],
  },
  {
    id: "size", says: "It will fit.", truth: "Memory has no walls. A missing comparison is an open door.",
    about: "Buffer overflows, reading too far, use after free",
    cwes: [118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 129, 131, 190, 191, 193, 415, 416, 457, 476, 672, 680, 681, 704, 763, 786, 787, 788, 805, 806, 822, 823, 824, 825, 843, 908],
  },
  {
    id: "notice", says: "We would notice.", truth: "You notice what you decided to look for, before it happened.",
    about: "Detection, patching, incident response",
    cwes: [117, 223, 532, 778],
  },
];
export const beliefById = Object.fromEntries(beliefs.map((belief) => [belief.id, belief])) as Record<BeliefId, Belief>;
