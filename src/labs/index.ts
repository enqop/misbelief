import type { Lab } from "../engine/types.ts";
import { assistant } from "./assistant.ts";
import { certificate } from "./certificate.ts";
import { detect } from "./detect.ts";
import { guestbook } from "./guestbook.ts";
import { heartbeat } from "./heartbeat.ts";
import { invoice } from "./invoice.ts";
import { login } from "./login.ts";
import { nameplate } from "./nameplate.ts";
import { packages } from "./packages.ts";
import { passwords } from "./passwords.ts";
import { pipeline } from "./pipeline.ts";
import { policy } from "./policy.ts";
import { preview } from "./preview.ts";
import { queue } from "./queue.ts";
import { seal } from "./seal.ts";
import { token } from "./token.ts";
import { transfer } from "./transfer.ts";
import { withdraw } from "./withdraw.ts";

/** In the order in which they are best learned. */
export const labs: Lab[] = [
  login, guestbook, assistant,
  token, transfer, certificate,
  invoice, policy,
  preview,
  withdraw,
  passwords, seal,
  packages, pipeline,
  heartbeat, nameplate,
  detect, queue,
];
export const labById = (id: string) => labs.find((lab) => lab.id === id);
