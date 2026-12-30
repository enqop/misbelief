/** Turns CISA's list of known exploited vulnerabilities into what the start page shows. */
import { beliefs } from "../content/beliefs.ts";
import type { BeliefId } from "./types.ts";

export interface KevEntry { cveID: string; vendorProject: string; product: string; vulnerabilityName: string; dateAdded: string; shortDescription: string; knownRansomwareCampaignUse?: string; cwes?: string[] }
export interface Exploited { id: string; product: string; what: string; added: string; belief: BeliefId | null }
export interface Feed { version: string; total: number; counts: Record<BeliefId, number>; unclear: number; ransomware: number; latest: Exploited[] }

/** The first CWE that a belief knows decides. */
export function beliefOf(cwes: string[] = []): BeliefId | null {
  for (const cwe of cwes) {
    const number = Number(cwe.replace("CWE-", ""));
    const found = beliefs.find((belief) => belief.cwes.includes(number));
    if (found) return found.id;
  }
  return null;
}
export function summarise(version: string, entries: KevEntry[], latest = 60): Feed {
  const counts = Object.fromEntries(beliefs.map((belief) => [belief.id, 0])) as Record<BeliefId, number>;
  let unclear = 0;
  let ransomware = 0;
  for (const entry of entries) {
    const belief = beliefOf(entry.cwes);
    if (belief) counts[belief]++;
    else unclear++;
    if (entry.knownRansomwareCampaignUse === "Known") ransomware++;
  }
  const newest = [...entries].sort((a, b) => (a.dateAdded < b.dateAdded ? 1 : a.dateAdded > b.dateAdded ? -1 : a.cveID.localeCompare(b.cveID))).slice(0, latest);
  return {
    version, total: entries.length, counts, unclear, ransomware,
    latest: newest.map((entry) => ({ id: entry.cveID, product: `${entry.vendorProject} ${entry.product}`.trim(), what: entry.shortDescription, added: entry.dateAdded, belief: beliefOf(entry.cwes) })),
  };
}
