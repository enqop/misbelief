/** The attack map. The attacker always takes the cheapest way that is left, so each defence moves the attack. */
import type { BeliefId } from "./types.ts";

export interface Place { id: string; name: string; x: number; y: number }
export interface Way { id: string; from: string; to: string; name: string; effort: number; belief: BeliefId }
export interface Defence { id: string; name: string; price: number; does: string; adds: Record<string, number> }

export const places: Place[] = [
  { id: "internet", name: "Internet", x: 60, y: 260 },
  { id: "laptop", name: "Laptop", x: 270, y: 70 },
  { id: "vpn", name: "VPN", x: 270, y: 185 },
  { id: "shop", name: "Web shop", x: 270, y: 300 },
  { id: "assistant", name: "AI assistant", x: 270, y: 400 },
  { id: "network", name: "Office network", x: 510, y: 120 },
  { id: "repo", name: "Code", x: 510, y: 235 },
  { id: "build", name: "Build server", x: 510, y: 440 },
  { id: "cloud", name: "Cloud account", x: 700, y: 330 },
  { id: "customers", name: "Customer data", x: 880, y: 200 },
];
export const ways: Way[] = [
  { id: "mail", from: "internet", to: "laptop", name: "A convincing message", effort: 2, belief: "identity" },
  { id: "leaked", from: "internet", to: "vpn", name: "A leaked password", effort: 2, belief: "identity" },
  { id: "unpatched", from: "internet", to: "vpn", name: "An old hole in the VPN", effort: 3, belief: "notice" },
  { id: "hole", from: "internet", to: "shop", name: "A hole in the web shop", effort: 3, belief: "data" },
  { id: "letter", from: "internet", to: "assistant", name: "A letter to the assistant", effort: 3, belief: "data" },
  { id: "package", from: "internet", to: "build", name: "A stolen package", effort: 4, belief: "supply" },
  { id: "tokenfile", from: "laptop", to: "repo", name: "A token in a file", effort: 2, belief: "secrecy" },
  { id: "flat", from: "laptop", to: "network", name: "One flat network", effort: 2, belief: "inside" },
  { id: "inside", from: "vpn", to: "network", name: "Inside is inside", effort: 1, belief: "inside" },
  { id: "machine", from: "shop", to: "cloud", name: "The machine's own role", effort: 2, belief: "permission" },
  { id: "tool", from: "assistant", to: "repo", name: "A tool with too many rights", effort: 2, belief: "permission" },
  { id: "workflow", from: "repo", to: "build", name: "A change to the workflow", effort: 2, belief: "supply" },
  { id: "deploy", from: "build", to: "cloud", name: "The deploy key", effort: 1, belief: "secrecy" },
  { id: "share", from: "network", to: "cloud", name: "Keys on a file share", effort: 2, belief: "secrecy" },
  { id: "trusted", from: "network", to: "customers", name: "The database trusts the network", effort: 2, belief: "inside" },
  { id: "reads", from: "cloud", to: "customers", name: "A role that reads everything", effort: 1, belief: "permission" },
];
export const defences: Defence[] = [
  { id: "passkeys", name: "Passkeys for everyone", price: 2, does: "A leaked password opens nothing, and a fake page gets nothing.", adds: { leaked: 6, mail: 3 } },
  { id: "patching", name: "Patch what is exposed within days", price: 2, does: "The VPN and the shop's libraries stop being old.", adds: { unpatched: 5, hole: 1 } },
  { id: "review", name: "Repair the shop's code", price: 2, does: "Placeholders, encoding, checks on every request.", adds: { hole: 4 } },
  { id: "least", name: "Small roles in the cloud", price: 3, does: "Each program can do its own job and nothing else.", adds: { machine: 3, reads: 5, tool: 1 } },
  { id: "segments", name: "Walls inside the network", price: 3, does: "Being inside no longer means being everywhere.", adds: { flat: 3, inside: 4, trusted: 3 } },
  { id: "asks", name: "The database asks who is there", price: 2, does: "No more trust because of where a request comes from.", adds: { trusted: 6, reads: 1 } },
  { id: "lock", name: "Lockfile and a week's wait", price: 1, does: "New versions of packages come in after others have looked.", adds: { package: 5 } },
  { id: "rules", name: "Two people for each release", price: 1, does: "Workflows and release tags need a second person.", adds: { workflow: 5 } },
  { id: "short", name: "Keys that last an hour", price: 2, does: "What is found in a file no longer works.", adds: { tokenfile: 4, share: 5, deploy: 2 } },
  { id: "asking", name: "The assistant asks first", price: 1, does: "Whatever leaves or changes something needs a person.", adds: { letter: 2, tool: 4 } },
  { id: "watch", name: "Someone watches, and may act", price: 3, does: "Each step can be noticed, so each step costs more.", adds: Object.fromEntries(ways.map((way) => [way.id, 1])) },
  { id: "monthly", name: "New passwords every 30 days", price: 1, does: "People choose Spring2027! and then Summer2027!", adds: {} },
  { id: "firewall", name: "A bigger firewall", price: 3, does: "The shop has to stay open for customers, and the attacker looks like one.", adds: { hole: 1 } },
  { id: "poster", name: "A yearly training video", price: 1, does: "People click a little less, for a few weeks.", adds: { mail: 1 } },
];

/** Which of the bought defences make the cheapest way longer today, and which could be given back unnoticed. */
export function worth(bought: string[]): { carries: Defence[]; idle: Defence[] } {
  const now = cheapest(bought).effort;
  const own = defences.filter((one) => bought.includes(one.id));
  const carries = own.filter((one) => cheapest(bought.filter((id) => id !== one.id)).effort < now);
  return { carries, idle: own.filter((one) => !carries.includes(one)) };
}
export const THEATRE = ["monthly", "firewall", "poster"];

export interface Route { ways: Way[]; effort: number }
export const effortOf = (way: Way, bought: string[]) => way.effort + defences.filter((one) => bought.includes(one.id)).reduce((sum, one) => sum + (one.adds[way.id] ?? 0), 0);

export function cheapest(bought: string[], from = "internet", to = "customers"): Route {
  const best = new Map<string, Route>([[from, { ways: [], effort: 0 }]]);
  const open = new Set([from]);
  while (open.size > 0) {
    const here = [...open].sort((a, b) => (best.get(a)?.effort ?? 0) - (best.get(b)?.effort ?? 0))[0] as string;
    open.delete(here);
    const route = best.get(here) as Route;
    for (const way of ways.filter((one) => one.from === here)) {
      const effort = route.effort + effortOf(way, bought);
      if (effort < (best.get(way.to)?.effort ?? Number.POSITIVE_INFINITY)) {
        best.set(way.to, { ways: [...route.ways, way], effort });
        open.add(way.to);
      }
    }
  }
  return best.get(to) as Route;
}

/** What the attacker can spend each year, and what you get to spend before it. */
export const rounds = [
  { year: 1, strength: 5, budget: 4, who: "Someone bored, with tools from a forum" },
  { year: 2, strength: 8, budget: 4, who: "A gang that sells access" },
  { year: 3, strength: 10, budget: 4, who: "A ransomware crew with a help desk" },
  { year: 4, strength: 12, budget: 4, who: "Specialists, paid by someone" },
  { year: 5, strength: 14, budget: 4, who: "A state with patience" },
];
