// @ts-nocheck -- throwaway e2e proof, #69838: dialogs over a full-screen page in the installed app
import * as P from "node:path"; import { it } from "vite-plus/test";
import { sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts"; import * as W from "./e2eWs.ts"; import * as A from "./e2eApp.ts"; import * as I from "./e2eInst.ts"; import * as M from "./e2eMore.ts"; const { out } = A, MAC = process.platform === "darwin";
const PAL = '[data-slot="command-dialog-popup"]', MED = '[data-slot="media-dialog-popup"]', ALERT = '[data-slot="alert-dialog-popup"]', SET = "[data-app-modal]";
const HELP = `const Z={vis:e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden"};Z.all=(s,r=document)=>[...r.querySelectorAll(s)].filter(Z.vis);Z.name=e=>(e.getAttribute("aria-label")||e.textContent).replace(/\\s+/g," ").trim();
Z.btn=(n,r=document)=>Z.all('button,a,[role="button"],[role="link"]',r).filter(e=>Z.name(e)===n);Z.who=e=>{const x=e?.closest('[data-slot*="dialog"],[data-app-modal]');return x?(x.dataset.appModal!==undefined?"settings":x.dataset.slot):(e?.tagName??"nothing")};
Z.top=s=>{const e=Z.all(s).at(-1);if(!e)return "ABSENT";const r=e.getBoundingClientRect(),p=[[.5,.5],[.1,.15],[.9,.15],[.1,.85],[.9,.85]].map(([x,y])=>document.elementFromPoint(r.x+r.width*x,r.y+r.height*y));const bad=p.filter(q=>!q||!(e.contains(q)||q.contains(e)&&q!==document.body&&q!==document.documentElement&&e.closest('[data-slot*=viewport]')===q));return bad.length?"COVERED "+bad.length+"/5 by "+[...new Set(bad.map(Z.who))].join():"ON TOP"};
Z.layer=s=>{let e=Z.all(s).at(-1);while(e&&getComputedStyle(e).zIndex==="auto")e=e.parentElement;return e?getComputedStyle(e).zIndex:"none"};
Z.spot=e=>{if(!e)return null;e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]};`;
const PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body style="font:18px sans-serif;margin:20px;background:#fff;color:#111"><h1>Dinner board</h1><table style="width:100%;border-spacing:0 14px;text-align:left">${["Tomato soup", "Rice bowl", "Pasta bake", "Bean tacos", "Fried noodles"].map((n, i) => `<tr><td>${n}</td><td>${20 + i * 5} min</td><td>${2 + i} people</td></tr>`).join("")}</table></body></html>`;
it("layers", async () => {
  D.os(); W.dropGitEnv(); const base = D.tmp("layers"), ctl = P.join(base, "ctl"); let a;
  await A.guard("run", async () => {
    D.build(D.LABEL); process.env.E2E_EXE = await I.install(base);
    a = await A.start(P.join(base, "app"), { automaticGitFetchInterval: 0, providerInstances: D.acp("", ctl) }); const { page } = a; page.setDefaultTimeout(15_000);
    const proj = D.gitRepo(P.join(base, "recipes")); D.addProject(a.home, proj); const id = await D.thread(a.home, proj, "HOLDTURN show me the board", "Dinner plan"), call = await D.agentCtl(ctl), r = await call("html_render", { title: "Dinner board", height: 380, html: PAGE });
    if (r.error || r.result?.isError) out(`html_render ${JSON.stringify(r).slice(0, 500)}`); await call("END"); await D.until(() => W.recs(a.home, "runs", id).some((x) => x.status === "completed"), 30_000, "turn over");
    await a.go(`#/${a.environmentId}/${encodeURIComponent(id)}`);
    const ev = (c) => page.evaluate(`(async()=>{${HELP}${c}})()`), has = (s) => ev(`return Z.all(${JSON.stringify(s)}).length`), top = (s) => ev(`return Z.top(${JSON.stringify(s)})`), layer = (s) => ev(`return Z.layer(${JSON.stringify(s)})`), wait = (s) => D.until(() => has(s), 9000, `${s} shows`), gone = async (s) => !!(await D.until(async () => !(await has(s)), 4000));
    const key = (k) => page.keyboard.press(k), kept = () => M.db(a.home)("select count(*) c from orchestration_v2_projection_threads where deleted_at is null")[0].c, shot = async (n) => D.png(`${D.LABEL}-${process.platform}-${n}`, await page.screenshot());
    const clickOn = async (e) => { const p = await ev(`const p=Z.spot(${e});await new Promise(r=>setTimeout(r,200));return p&&Z.spot(${e})`); if (!p) throw new Error(`nothing to click: ${e}`); await page.mouse.click(...p); };
    if (!(await D.until(() => ev(`return Z.btn("Open full screen").length`), 40_000))) { await shot("no-page"); throw new Error("thread does not show the page"); } await sleep(2500);
    out(`app up, installed ${process.env.E2E_EXE}, page ${new URL(page.url()).protocol} ${(await page.evaluate(() => navigator.userAgent)).match(/Electron\/\S+/)}, window ${await ev('return innerWidth+"x"+innerHeight')}`); await shot("0-thread");
    const clear = async () => { for (let i = 0; i < 6 && (await has(`${PAL},${MED},${ALERT},${SET},[role="dialog"]`)); i++) { await key("Escape"); await sleep(500); } };
    const step = async (n, f) => { try { out(`RESULT ${n} | ${await f()}`); } catch (e) { out(`STOPPED ${n} | ${String(e.stack ?? e).slice(0, 500).replace(/\n/g, " / ")}`); await shot(`stopped-${n.replace(/\W+/g, "-")}`).catch(() => {}); } await clear().catch(() => {}); };
    const full = async () => { await clickOn(`Z.btn("Open full screen")[0]`); await wait(MED); await sleep(1300); await clickOn(`Z.btn("Reset zoom",Z.all('${MED}')[0])[0]`); await sleep(300); };
    const palette = async (q, enter) => { await key(MAC ? "Meta+k" : "Control+k"); await wait(PAL); await sleep(400); await page.keyboard.type(q, { delay: 25 }); await sleep(800); if (enter) await key("Enter"); };
    const escape = async (s) => { await key("Escape"); const g = await gone(s); await sleep(400); return `Escape closed it ${g}, page still open ${(await has(MED)) === 1}`; }, last = async () => { await key("Escape"); return `next Escape closed the page ${await gone(MED)}`; };
    await step("page alone", async () => { await full(); await shot("1-page"); return `${await top(MED)}, layer ${await layer(MED)}, ${await last()}`; });
    for (const [n, q, enter, s] of [["palette", "theme", false, PAL], ["settings", "open settings", true, SET], ["delete question", "delete", true, ALERT]]) await step(`page: ${n}`, async () => { await full(); await palette(q, enter); await wait(s); await sleep(1300); const z = await top(s), l = `${await layer(s)} over ${await layer(MED)}`; await shot(`2-${n.split(" ")[0]}`); return `${z}, layer ${l}, ${await escape(s)}, threads kept ${kept()}, ${await last()}`; });
    await step("page: delete question, mouse on Cancel", async () => { await full(); await palette("delete", true); await wait(ALERT); await sleep(900); await clickOn(`Z.btn("Cancel",Z.all('${ALERT}').at(-1))[0]`); const g = await gone(ALERT); await sleep(400); return `question gone ${g}, page still open ${(await has(MED)) === 1}, threads kept ${kept()}`; });
    await step("no page: delete question", async () => { await palette("delete", true); await wait(ALERT); await sleep(900); const z = await top(ALERT); await shot("3-plain-delete"); await key("Escape"); return `${z}, Escape closed it ${await gone(ALERT)}, threads kept ${kept()}, page open ${(await has(MED)) > 0}`; });
    out(`uncaught in the log ${(a.log().match(/uncaught|unhandled/gi) ?? []).length}`);
  });
  if (a) await a.close(); out("done");
}, 2_100_000);
