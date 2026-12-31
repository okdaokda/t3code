// @ts-nocheck -- throwaway e2e proof
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as Net from "node:net"; import * as Http from "node:http"; import * as OS from "node:os"; import * as P from "node:path";
import { binTs, freePort, out as raw, sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts";
export { CP, FS, Net, Http, OS, P, D, sleep, freePort };
export const win = process.platform === "win32", mac = process.platform === "darwin", linux = !win && !mac, LABEL = D.LABEL, T0 = Date.now(), until = D.until;
export const out = (s) => raw(`${LABEL} ${((Date.now() - T0) / 1000).toFixed(1)}s ${s}`);
export const flat = (t) => t.replace(/\s*\n+\s*/g, " / ").trim();
export const shot = async (p, n) => { const b = await p.screenshot(); if (process.env.E2E_SHOTS) { FS.mkdirSync(process.env.E2E_SHOTS, { recursive: true }); FS.writeFileSync(P.join(process.env.E2E_SHOTS, `${LABEL}-${n}.png`), b); } else await D.png(`${LABEL}-${n}`, b); };
export const build = () => { if (process.env.E2E_BUILT !== "1") D.build(LABEL); };
export const lanIp = () => Object.entries(OS.networkInterfaces()).filter(([n]) => !/docker|br-|veth|vEthernet|WSL|utun|bridge/i.test(n)).flatMap(([, a]) => a).find((a) => a.family === "IPv4" && !a.internal)?.address;
export const host = (name, ip = "127.0.0.1") => { const line = `${ip} ${name}`; if (win) { FS.appendFileSync("C:\\Windows\\System32\\drivers\\etc\\hosts", `\r\n${line}\r\n`); CP.spawnSync("ipconfig", ["/flushdns"]); } else CP.execSync(`grep -q '${name}' /etc/hosts || echo '${line}' | sudo -n tee -a /etc/hosts >/dev/null`); };
export const killPid = (c) => { if (win) CP.spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"]); else try { process.kill(-c.pid, "SIGKILL"); } catch { try { c.kill("SIGKILL"); } catch {} } };
const env = (root, extra = {}) => { FS.mkdirSync(P.join(root, "user"), { recursive: true }); return D.cleanEnv({ ...(linux ? { HOME: P.join(root, "user"), XDG_CONFIG_HOME: P.join(root, "user", ".config"), ELECTRON_DISABLE_SANDBOX: "1" } : {}), ...extra }); };
const tools = (home, e) => ({
  cli: (...a) => new Promise((ok) => CP.execFile(process.execPath, [binTs, ...a, "--base-dir", home], { env: e, cwd: P.dirname(home), timeout: 90_000, maxBuffer: 1 << 26 }, (x, o, r) => ok(o + r))),
});
const codeOf = (cli) => async () => { const o = await cli("pair"), t = /token=([A-Za-z0-9]+)/.exec(o)?.[1]; if (!t) throw new Error("pair " + o.slice(-400)); return t; };
/** A headless T3 server from this revision's source. */
export async function server(root, label, { settings = {}, bind = "127.0.0.1", extra = {} } = {}) {
  const home = P.join(root, "home"), ud = P.join(home, "userdata"); FS.mkdirSync(ud, { recursive: true }); FS.writeFileSync(P.join(ud, "settings.json"), JSON.stringify({ automaticGitFetchInterval: 0, ...settings }));
  const port = await freePort(), origin = `http://127.0.0.1:${port}`, e = env(root, { T3CODE_ENVIRONMENT_LABEL: label, ...extra }); let child, log = "";
  const s = { home, port, origin, label, ...tools(home, e), log: () => log, start: async () => { child = CP.spawn(process.execPath, [binTs, "serve", "--base-dir", home, "--host", bind, "--port", String(port), "--no-browser", "--log-level", "info"], { env: e, cwd: root, detached: !win, stdio: ["ignore", "pipe", "pipe"] }); child.stdout.on("data", (d) => (log += d)); child.stderr.on("data", (d) => (log += d)); await until(async () => { if (child.exitCode !== null) throw new Error("server ended " + log.slice(-800)); try { return (await fetch(origin + "/.well-known/t3/environment")).ok; } catch {} }, 120_000, "server " + label); }, kill: async () => { killPid(child); await sleep(700); } };
  s.code = codeOf(s.cli); await s.start(); s.id = (await (await fetch(origin + "/.well-known/t3/environment")).json()).environmentId; return s;
}
const apps = []; process.on("exit", () => { for (const a of apps) try { killPid(a.process()); } catch {} });
/** The real unpackaged Electron app, started through playwright so that the main process can be asked too. */
export async function app(root, { settings = {}, extra = {}, args = [], label = "laptop", size = [1280, 860], scheme = "dark" } = {}) {
  const home = P.join(root, "home"), ud = P.join(home, "userdata"), runtime = P.join(ud, "server-runtime.json"); FS.mkdirSync(ud, { recursive: true }); FS.writeFileSync(P.join(ud, "settings.json"), JSON.stringify({ automaticGitFetchInterval: 0, ...settings })); FS.rmSync(runtime, { force: true });
  const e = env(root, { T3CODE_HOME: home, T3CODE_PORT: String(await freePort()), T3CODE_DESKTOP_USER_DATA_DIR: P.join(root, "ud"), T3CODE_DISABLE_AUTO_UPDATE: "true", T3CODE_ENVIRONMENT_LABEL: label, ...extra });
  const a = await D.pw()._electron.launch({ executablePath: D.electronExe(), args: [...(linux ? ["--no-sandbox", "--disable-gpu", `--password-store=${process.env.E2E_STORE ?? "basic"}`] : mac ? ["--use-mock-keychain"] : []), "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4", ...args, "dist-electron/boot.cjs"], cwd: D.desktop, env: e, timeout: 120_000 });
  let log = ""; a.process().stdout?.on("data", (d) => (log += d)); a.process().stderr?.on("data", (d) => (log += d));
  apps.push(a); const page = await a.firstWindow({ timeout: 120_000 }); page.setDefaultTimeout(15_000); await until(() => FS.existsSync(runtime), 120_000, "backend " + log.slice(-800)); await until(() => page.evaluate(() => !!window.desktopBridge).catch(() => false), 60_000, "desktop bridge"); await sleep(1500);
  const origin = JSON.parse(FS.readFileSync(runtime, "utf8")).origin, id = (await (await fetch(origin + "/.well-known/t3/environment")).json()).environmentId;
  await D.client(page, {}); await page.emulateMedia({ colorScheme: scheme }); await page.reload(); await sleep(3000);
  for (const n of ["Start without an agent", "Start"]) { const b = page.getByRole("button", { name: n, exact: true }).filter({ visible: true }).first(); if (await b.count()) { await b.click().catch(() => {}); await sleep(1500); } }
  await a.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), size); await sleep(500);
  const t = tools(home, D.cleanEnv(linux ? { HOME: P.join(root, "user") } : {}));
  return { electron: a, p: page, home, origin, id, ...t, code: codeOf(t.cli), log: () => log, go: async (h) => { await page.evaluate((h) => { location.hash = h; }, "#" + h); await sleep(1500); }, text: async () => flat(await page.evaluate(() => document.body.innerText)), close: async () => { killPid(a.process()); await sleep(800); } };
}
/** Adds a machine in Settings by typing its address and a fresh code. */
export async function addEnv(a, x, url) {
  const { p } = a; await a.go("/settings/connections"); await p.getByRole("button", { name: "Add environment" }).first().click(); const d = p.locator('[data-slot="dialog-popup"][data-open]').last(), r = d.getByText("Remote link").first(); await sleep(500); if (await r.count()) await r.click().catch(() => {});
  await d.getByPlaceholder("backend.example.com").fill(url); await d.getByPlaceholder("PAIRCODE").fill(await x.code()); await d.getByRole("button", { name: "Add environment" }).last().click(); await p.getByPlaceholder("PAIRCODE").waitFor({ state: "hidden", timeout: 20_000 }); await sleep(1200);
}
/** Plain TCP forward: a second address for the same server. */
export const forward = (from, ip, to) => new Promise((ok) => { const s = Net.createServer((c) => { const o = Net.connect(to, "127.0.0.1"); c.pipe(o).pipe(c); c.on("error", () => o.destroy()); o.on("error", () => c.destroy()); }).listen(from, ip, () => ok(s)); });
/** Route that looks like a tunnel to the server (x-forwarded-for), so the 50 MB attachment limit applies. */
export const tunnel = async (to) => { const h = { "x-forwarded-for": "203.0.113.7" }, s = Http.createServer((q, r) => { const u = Http.request({ host: "127.0.0.1", port: to, path: q.url, method: q.method, headers: { ...q.headers, ...h } }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }); u.on("error", () => r.destroy()); q.on("error", () => u.destroy()); q.pipe(u); });
  s.on("upgrade", (q, c, b) => { const u = Net.connect(to, "127.0.0.1", () => { u.write(`${q.method} ${q.url} HTTP/1.1\r\n` + Object.entries({ ...q.headers, ...h }).map(([k, v]) => `${k}: ${v}`).join("\r\n") + "\r\n\r\n"); u.write(b); u.pipe(c); c.pipe(u); }); u.on("error", () => c.destroy()); c.on("error", () => u.destroy()); u.on("close", () => c.destroy()); }); const port = await freePort(); await new Promise((ok) => s.listen(port, "127.0.0.1", ok)); return port; };
export const part = async (a, name, f) => { try { await f(); } catch (e) { out(`STOPPED ${name}: ${flat(String(e.stack ?? e)).slice(0, 900)}`); try { out("screen " + (await a.text()).slice(-600)); await shot(a.p, `stopped-${name}`); } catch {} } };
