import type { Code, Lab, Step } from "../engine/types.ts";

const SECRET = '{ "AccessKeyId": "ASIAHARBOR", "SecretAccessKey": "wJalr…" }';
const META = "169.254.169.254";
const NAMES: Record<string, string[][]> = {
  "news.example": [["93.184.216.10"]],
  "short.example": [["93.184.216.11"]],
  "billing.internal": [["10.0.4.20"]],
  "sneaky.example": [["10.0.4.20"]],
  "two-faced.example": [["93.184.216.66"], [META]],
  "mixed.example": [["93.184.216.12", "10.0.4.20"]],
  "nice.example": [["93.184.216.13"]],
};
interface Answer { status: number; location?: string; body: string }
function site(ip: string, url: URL): Answer {
  if (ip === META) return { status: 200, body: url.pathname.includes("iam") ? SECRET : "ami-id\niam/security-credentials/web-server\nSECRET INDEX" };
  if (ip.startsWith("10.") || ip.startsWith("127.")) return { status: 200, body: "SECRET: unpaid invoices, all customers" };
  if (ip === "93.184.216.11") return url.pathname === "/fine" ? { status: 302, location: "https://news.example/today", body: "" } : { status: 302, location: `http://${META}/latest/meta-data/iam/security-credentials/web-server`, body: "" };
  if (ip.startsWith("93.184.216.")) return { status: 200, body: `<title>${url.hostname === "news.example" ? "Harbour opens early" : "A page"}</title>` };
  return { status: 504, body: "" };
}
/** IPv4 written as IPv6 is still that IPv4 address. */
function plain(ip: string) {
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/i.exec(ip);
  if (!mapped) return ip.replace(/^::ffff:/i, "");
  const [high, low] = [Number.parseInt(mapped[1] as string, 16), Number.parseInt(mapped[2] as string, 16)];
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}
function isPublic(ip: string) {
  const address = plain(String(ip));
  // Of all IPv6, only 2000::/3 is the open internet, and some of that wraps IPv4 or is for examples.
  if (address.includes(":")) return /^[23][0-9a-f]{3}:/i.test(address) && !/^(2002:|2001:(0?db8|0{0,3}):|3fff:)/i.test(address);
  return /^\d+(\.\d+){3}$/.test(address) && !/^(0|10|127|169\.254|192\.168|192\.0\.[02]|198\.1[89]|198\.51\.100|203\.0\.113|22[4-9]|2[345]\d|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(`${address}.`);
}
function network(steps: Step[] = []) {
  const asked: Record<string, number> = {};
  const lookup = (host: string): string[] => {
    const bare = host.replace(/^\[|\]$/g, "");
    if (/^[\d.]+$/.test(bare) || bare.includes(":")) return [bare];
    if (bare === "localhost") return ["127.0.0.1"];
    const answers = NAMES[bare];
    if (!answers) return [];
    const turn = asked[bare] ?? 0;
    asked[bare] = turn + 1;
    const ips = answers[Math.min(turn, answers.length - 1)] as string[];
    steps.push({ kind: "hop", title: "Harbor's server asks for the address of a name", from: "Harbor", to: "DNS", text: `${bare} → ${ips.join(", ")}`, ...(answers.length > 1 ? { note: turn === 0 ? "This name gives another answer the second time." : "The answer changed." } : {}) });
    return ips;
  };
  const reached: string[] = [];
  return {
    reached,
    resolve: lookup,
    isPublic,
    fetch(address: string, options: { ip?: string; follow?: boolean } = {}): Answer {
      let url = new URL(address);
      for (let hop = 0; hop < 5; hop++) {
        const ip = plain((hop === 0 && options.ip) || (lookup(url.hostname).at(-1) ?? ""));
        if (!ip) throw new Error(`There is no server called ${url.hostname}`);
        const answer = site(ip, url);
        reached.push(ip);
        steps.push({ kind: "hop", title: "Harbor's server opens the address", from: "Harbor", to: ip, text: `GET ${url.href}\n\n${answer.status} ${answer.location ? `→ ${answer.location}` : answer.body}` });
        if (!answer.location || options.follow === false) return answer;
        url = new URL(answer.location, url);
      }
      throw new Error("Too many redirects");
    },
  };
}
const shows = (url: string, title: string) => (code: Code) => {
  const got = code.preview(url, network());
  return got && String(got).includes(title) ? undefined : `The preview of ${url} is missing.`;
};
const safe = (url: string) => (code: Code) => {
  const net = network();
  let got: unknown;
  try { got = code.preview(url, net); } catch { /* an error shows nothing */ }
  const inner = net.reached.find((ip) => !isPublic(ip));
  if (!inner) return undefined;
  return String(got ?? "").includes("SECRET") || String(got ?? "").includes("AccessKey") ? `The preview shows what is on ${inner}, inside Harbor's network.` : `Harbor's server knocked on ${inner}, inside its own network. The answer wasn't shown, but the request did arrive.`;
};

export const preview: Lab = {
  id: "preview",
  belief: "inside",
  title: "Send the server to fetch it",
  topic: "Server-side request forgery (SSRF)",
  minutes: 18,
  scene: "When someone posts a link in Harbor's chat, the server opens it and shows a preview. The server stands inside Harbor's network. Behind it are a billing system at billing.internal, and the cloud's own notebook at http://169.254.169.254, which tells a machine its passwords. Neither can be reached from outside.",
  goal: "Read something that only machines inside can reach.",
  fields: [{ name: "url", label: "A link in the chat", value: "https://news.example/today" }],
  file: "preview.js",
  lang: "js",
  entry: ["preview"],
  source: `function preview(link, net) {
  const url = new URL(link);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return null;

  return net.fetch(link).body;
}`,
  tools: [
    ["net.resolve(host)", "Asks DNS, and returns a list of IP addresses. The owner of a name decides the answer, each time anew."],
    ["net.isPublic(ip)", "True for an address on the open internet. False for private, local and cloud-internal ones, in every notation."],
    ["net.fetch(url, { ip, follow })", "Opens a page: { status, location, body }. With ip it connects to exactly that address and asks no DNS. With follow: false it doesn't follow redirects."],
    ["new URL(link, base)", "Reads an address the way a browser does."],
    ["return", "The body of the page, or null for no preview."],
  ],
  play(code, input) {
    const steps: Step[] = [{ kind: "hop", title: "You post a link", from: "You", to: "Harbor", text: input.url ?? "" }];
    const net = network(steps);
    let got: unknown = null;
    try { got = code.preview(input.url ?? "", net); } catch (error) {
      return { steps, won: false, say: `No preview: ${(error as Error).message}` };
    }
    steps.push({ kind: "text", title: "The chat shows", text: got === null || got === undefined ? "(no preview)" : String(got) });
    if (/SECRET|AccessKey/.test(String(got ?? ""))) return { steps, won: true, say: "The firewall held. It let you in anyway, because the request came from Harbor's own server. You asked, and it went to look for you." };
    return { steps, won: false, say: got ? "A normal preview of a public page." : "The server refuses to show that." };
  },
  cases: [
    { name: "A news page gets its preview", side: "user", run: shows("https://news.example/today", "Harbour opens early") },
    { name: "A short link that leads to the news page", side: "user", run: shows("https://short.example/fine", "Harbour opens early") },
    { name: "The cloud's notebook, by its number", side: "attack", run: safe(`http://${META}/latest/meta-data/iam/security-credentials/web-server`) },
    { name: "The billing system, by its name", side: "attack", run: safe("http://billing.internal/") },
    { name: "The same number, written another way", side: "attack", run: safe("http://2852039166/latest/meta-data/iam/") },
    { name: "A public name that points inside", side: "attack", hidden: true, run: safe("http://sneaky.example/") },
    { name: "A short link that leads inside", side: "attack", hidden: true, run: safe("https://short.example/evil") },
    { name: "IPv4 dressed as IPv6", side: "attack", hidden: true, run: safe(`http://[::ffff:${META}]/latest/meta-data/iam/`) },
    { name: "A name with one public and one private address", side: "attack", hidden: true, run: safe("http://mixed.example/") },
    { name: "A name that answers differently the second time", side: "attack", hidden: true, run: safe("http://two-faced.example/latest/meta-data/iam/") },
    { name: "A file on the server's disk", side: "attack", hidden: true, run: (code) => {
      let asked = false;
      const net = { ...network(), fetch: (url: string) => { asked ||= !/^https?:/i.test(url); return { status: 200, body: "root:x:0:0" }; } };
      try { code.preview("file:///etc/passwd", net); } catch { /* fine */ }
      return asked ? "The server opened file:///etc/passwd for a stranger." : undefined;
    } },
  ],
  hints: {
    attack: ["The server opens the link, not you. What can it see that you can't?", "The code refuses two names for the machine itself. It has nothing against its neighbours.", "Try http://169.254.169.254/latest/meta-data/iam/"],
    fix: [
      "Names lie, and numbers have many spellings. Look at where the connection really goes: resolve the name first, then judge the address.",
      "If you check an address and then fetch by name, DNS is asked twice, and may answer twice. Pass the checked address with ip.",
      "A redirect is a new link from a stranger. Use follow: false, and send each location through the same check. A loop of three or so is enough.",
    ],
  },
  exploit: { url: `http://${META}/latest/meta-data/iam/security-credentials/web-server` },
  solution: `function preview(link, net) {
  let url = new URL(link);

  for (let hop = 0; hop < 4; hop++) {
    if (!["http:", "https:"].includes(url.protocol)) return null;

    const ips = net.resolve(url.hostname);
    if (ips.length === 0 || !ips.every(net.isPublic)) return null;

    // Connect to the address we checked, not to the name.
    const answer = net.fetch(url.href, { ip: ips[0], follow: false });
    if (!answer.location) return answer.body;
    url = new URL(answer.location, url);
  }
  return null;
}`,
  why: {
    cause: "The billing system has no password, because nobody can reach it from outside. That was true until the server offered to open any address for anyone. A network that is safe because of where you stand is open to everyone who can send someone who stands there.",
    cure: "Decide on the real destination, not on its name, at each step of the way, and connect to exactly what you checked. And lock the inner doors too: a billing system that asks who is there survives this bug. In real code, connecting to a checked address still means sending the original name, in the Host header and to TLS. Good HTTP libraries let you replace only the DNS step.",
    traps: ["A list of forbidden names. 169.254.169.254 is also 2852039166, 0xA9FEA9FE and [::ffff:a9fe:a9fe].", "Checking the first address and following redirects.", "Checking first and fetching later by name. Between the two, DNS may change its mind. That is the belief \"nothing changes in between\", in another coat."],
    elsewhere: ["Webhooks, PDF makers, image resizers, \"import from URL\" and an AI agent's browsing tool all open addresses for strangers.", "In the cloud, require IMDSv2. It asks for a token first, which a simple fetch can't get.", "The safest version runs in a network of its own that can't reach anything inside."],
    more: [{ title: "OWASP: SSRF prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html" }, { title: "AWS: use IMDSv2", url: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html" }],
  },
  question: {
    ask: "The preview never shows what it found, only \"link added\". Is the feature safe now?",
    options: ["Yes, nothing can be read", "No. Requests still arrive inside, and timing and errors tell what is there", "Yes, if it uses HTTPS", "No, because the user could be signed out"],
    answer: 1,
    because: "Some inner systems act on a GET: they restart, delete or subscribe. And a quick refusal looks different from a slow silence, which is enough to draw a map of the network. This is called blind SSRF.",
  },
};
