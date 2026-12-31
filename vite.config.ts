import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** While you develop, your progress is also written to .learner/progress.json, so that the skills for
 * coding agents know what you have done. It never leaves your computer, and git ignores it. */
const learner: Plugin = {
  name: "learner",
  configureServer(server) {
    server.middlewares.use("/__progress", (request, response) => {
      const own = request.headers["sec-fetch-site"] === "same-origin";
      if (request.method !== "POST" || !own) { response.statusCode = 403; response.end(); return; }
      let body = "";
      request.on("data", (chunk) => { body += chunk; if (body.length > 500_000) request.destroy(); });
      request.on("end", async () => {
        try {
          const text = JSON.stringify(JSON.parse(body), null, 2);
          await mkdir(".learner", { recursive: true });
          await writeFile(".learner/progress.json", text);
          response.statusCode = 204;
        } catch { response.statusCode = 400; }
        response.end();
      });
    });
  },
};

/** What the page may load. The dev server needs more than this, so it is only added to the build.
 * Your code is compiled in a worker, and the page itself never evaluates text. */
const policy: Plugin = {
  name: "policy",
  apply: "build",
  transformIndexHtml: () => [{
    tag: "meta", injectTo: "head-prepend",
    attrs: { "http-equiv": "Content-Security-Policy", content: "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'" },
  }],
};

export default defineConfig({
  // Relative, so that the site works in any folder, such as on GitHub Pages.
  base: "./",
  plugins: [react(), tailwindcss(), learner, policy],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  worker: { format: "es" },
  server: { host: "127.0.0.1" },
});
