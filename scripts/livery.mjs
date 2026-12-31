// Runs the tools of Livery with Vite, which is here anyway. They are written for Bun.
import { runnerImport } from "vite";
await runnerImport("./scripts/livery/cli/index.ts", { configFile: false, logLevel: "error" });
