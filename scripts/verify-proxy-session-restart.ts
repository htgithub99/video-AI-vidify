// Two real Chrome windows, two proxies, and an app that dies and comes back in between.
// Each window must stay open and keep using its own proxy only. No internet is needed: the test proxies record who asked for what.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROXY_SESSION } from "../src/constants/proxy.js";
import { delayAsync } from "../src/lib/asyncUtils.js";
import { closeChromeProfile, findChromePids, isChromeProfileRunning, launchDetachedChrome, waitForChromeProfile } from "../src/server/services/chromeProcess.js";
import { findNativeChrome, nativeProxyChromeArgs, startProxyRelay } from "../src/server/services/nativeProxyBrowser.js";
import { ProxyService } from "../src/server/services/proxyService.js";
import { transformProxySecret } from "../src/server/services/proxySecretStore.js";

const phase = process.env.PROXY_RESTART_PHASE;
const plain = async (value: string) => value;

if (phase) {
  // A separate process plays the app. Exit codes and one JSON line are all the parent reads.
  const { directory, ids, crash } = JSON.parse(process.env.PROXY_RESTART_INPUT!) as { directory: string; ids: string[]; crash?: boolean };
  const service = new ProxyService(directory, plain);
  await service.restore();
  const sessions = Object.fromEntries((await service.list()).map((p) => [p.id, p.session]));
  if (phase === "open") for (const id of ids) await service.openSession(id, "studio");
  if (phase === "locked") await assert.rejects(service.remove(ids[0]), /Đóng phiên/);
  if (phase === "close") await service.closeSession(ids[0]);
  process.stdout.write("RESULT" + JSON.stringify(sessions) + "\n");
  await delayAsync(500);
  if (crash) process.kill(process.pid, "SIGKILL");
  await service.shutdown();
  process.exit(0);
}

const app = (name: string, input: object) =>
  new Promise<Record<string, string>>((resolve, reject) => {
    const child = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url)], { env: { ...process.env, PROXY_RESTART_PHASE: name, PROXY_RESTART_INPUT: JSON.stringify(input) }, stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.once("exit", () => {
      const line = out.split("\n").find((l) => l.startsWith("RESULT"));
      if (line) resolve(JSON.parse(line.slice(6)));
      else reject(new Error(name + " failed\n" + out.slice(-2000)));
    });
  });

async function upstream(user: string) {
  const asked: string[] = [];
  const expected = "Basic " + Buffer.from(user + ":secret").toString("base64");
  const server = http.createServer((_req, res) => res.end("ok"));
  server.on("connect", (req, socket) => {
    socket.on("error", () => {});
    const ok = req.headers["proxy-authorization"] === expected;
    asked.push((ok ? "" : "WRONG-LOGIN ") + req.url);
    socket.end(ok ? "HTTP/1.1 502 Test\r\n\r\n" : "HTTP/1.1 407 No\r\n\r\n");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { user, asked, port: (server.address() as net.AddressInfo).port, close: () => server.close() };
}
const saw = async (proxy: { asked: string[] }, host: string) => {
  for (let i = 0; i < 60; i++) {
    if (proxy.asked.some((url) => url.includes(host))) return true;
    await delayAsync(250);
  }
  return false;
};

const directory = await mkdtemp(path.join(os.tmpdir(), "vidify-proxy-restart-"));
const proxies = [await upstream("alpha"), await upstream("beta")];
const setup = new ProxyService(directory, plain, undefined, async (profilePath, proxy, _url, diagnostics, port) => {
  // Same launch as the real one, minus the exit-IP lookup that needs the internet.
  const relay = await startProxyRelay(proxy, diagnostics, port);
  await launchDetachedChrome(findNativeChrome(), nativeProxyChromeArgs(profilePath, relay.server, "https://first.example/"));
  assert.ok(await waitForChromeProfile(profilePath, PROXY_SESSION.BOOT_TIMEOUT_MS), "Chrome starts");
  const { EventEmitter } = await import("node:events");
  return Object.assign(new EventEmitter(), { ip: "", isAlive: async () => true, open: async () => {}, close: async () => {}, detach: () => relay.close() }) as never;
});
void transformProxySecret;
const profiles = [];
for (const p of proxies) profiles.push(await setup.save({ name: p.user, protocol: "http", host: "127.0.0.1", port: p.port, username: p.user, password: "secret", notes: "" }));
const ids = profiles.map((p) => p.id);
const folder = (id: string) => path.join(directory, "proxy-browser-profiles", id);
try {
  for (const id of ids) await setup.openSession(id, "browser");
  const ports = await Promise.all(ids.map(async (id) => JSON.parse(await readFile(path.join(folder(id), PROXY_SESSION.META_FILE), "utf8")).port as number));
  assert.notEqual(ports[0], ports[1], "every profile has its own local port");
  for (const p of proxies) assert.ok(await saw(p, "first.example"), p.user + " carries its own window");
  const before = await findChromePids(ids.map(folder));
  await setup.dispose();
  assert.ok(await isChromeProfileRunning(folder(ids[0])) && await isChromeProfileRunning(folder(ids[1])), "both windows survive the app closing");
  process.stdout.write("PASS windows stay open when the app stops\n");

  proxies.forEach((p) => (p.asked.length = 0));
  const reopened = await app("open", { directory, ids });
  assert.deepEqual(ids.map((id) => reopened[id]), ["open", "open"], "the screen shows both as open after a restart");
  for (const p of proxies) assert.ok(await saw(p, "studio.youtube.com"), p.user + " serves its window again");
  assert.deepEqual(await findChromePids(ids.map(folder)), before, "same windows, nothing relaunched");
  for (const p of proxies) assert.ok(!p.asked.some((url) => url.startsWith("WRONG")), "no window reached another profile's proxy");
  process.stdout.write("PASS same windows reattached, each to its own proxy\n");

  await app("locked", { directory, ids, crash: true });
  assert.equal((await app("again", { directory, ids }))[ids[0]], "open", "a crash is survived as well");
  process.stdout.write("PASS open profile stays protected, crash survived\n");

  await app("close", { directory, ids });
  assert.equal(await isChromeProfileRunning(folder(ids[0])), false, "closing works after a restart");
  assert.equal(await isChromeProfileRunning(folder(ids[1])), true, "only the chosen window closes");
  assert.deepEqual(await app("again", { directory, ids }).then((s) => ids.map((id) => s[id])), ["closed", "open"]);
  process.stdout.write("PASS close ends one window only\n");
} finally {
  await Promise.all(ids.map((id) => closeChromeProfile(folder(id))));
  proxies.forEach((p) => p.close());
}
process.exit(0);
