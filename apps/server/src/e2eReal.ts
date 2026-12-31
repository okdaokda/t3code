// @ts-nocheck -- throwaway e2e proof: real key events on Linux, macOS and Windows
import * as RL from "node:readline"; import { CP, D, P, win, mac, sleep, out } from "./e2eLab.ts";
export async function keys(a) {
  let ps; const wait = []; const send = (s) => new Promise((r) => { wait.push(r); ps.stdin.write(`${s}\n`); });
  if (win) { ps = CP.spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", P.join(import.meta.dirname, "e2eKeys.ps1")], { stdio: ["pipe", "pipe", "inherit"], env: D.cleanEnv({ PSModulePath: "" }) }); const ready = new Promise((r) => wait.push(r)); RL.createInterface({ input: ps.stdout }).on("line", (l) => wait.shift()?.(l)); out(`key helper ${await ready}`); }
  const run = (c, x) => { const r = CP.spawnSync(c, x, { encoding: "utf8", timeout: 20_000 }); return `${r.status} ${((r.stdout ?? "") + (r.stderr ?? "")).trim().slice(0, 160)}`; }, osa = (s) => run("osascript", ["-e", `tell application "System Events" to ${s}`]);
  const front = async () => { const w = await a.electron.browserWindow(a.p);
    if (win) { const h = await w.evaluate((b) => { b.show(); b.focus(); const x = b.getNativeWindowHandle(); return String(x.length === 8 ? x.readBigUInt64LE() : x.readUInt32LE()); }), r = await send(`front ${h}`); if (r.split(" ")[2] !== h) out(`NOT IN FRONT: ${r}`); }
    else { if (mac) await a.electron.evaluate(({ app }) => app.focus({ steal: true })); await w.evaluate((b) => { b.show(); b.focus(); }); if (mac) osa(`set frontmost of (first process whose unix id is ${a.electron.process().pid}) to true`); } await sleep(700); };
  const mod = async (c) => win ? send(`combo 17,16 ${c.toUpperCase().charCodeAt(0)} 0 1 60`) : mac ? osa(`keystroke "${c}" using {command down, shift down}`) : run("xdotool", ["key", `ctrl+shift+${c}`]);
  const type = async (s) => win ? send(`type ${s}`) : mac ? osa(`keystroke "${s}"`) : run("xdotool", ["type", "--delay", "25", s]);
  return { front, mod, type, close: () => ps?.kill() };
}
