// Chrome processes that must outlive this server: start them outside our process tree, recognise them again
// after a restart by their profile folder, and close exactly the one asked for.
import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { CHROME_PROCESS } from "../../constants/proxy.js";
import { FB_VIA_BROWSER } from "../../constants/facebookVia.js";
import { delayAsync } from "../../lib/asyncUtils.js";

const isWindows = process.platform === "win32";

const runPowerShell = (script: string) =>
  new Promise<string | null>((resolve) => {
    execFile(FB_VIA_BROWSER.POWERSHELL_EXE, [FB_VIA_BROWSER.PS_NO_PROFILE, FB_VIA_BROWSER.PS_COMMAND, script], { windowsHide: true, timeout: CHROME_PROCESS.POWERSHELL_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => resolve(error ? null : stdout));
  });

/** Start Chrome so that restarting or stopping the app never takes it down. */
export async function launchDetachedChrome(executablePath: string, launchArgs: string[]): Promise<ChildProcess | undefined> {
  if (isWindows) {
    const quotedArgs = launchArgs.map(FB_VIA_BROWSER.quoteWinArg).join(FB_VIA_BROWSER.SPACE);
    const cmdLine = FB_VIA_BROWSER.win32CreateCommandLine(executablePath, quotedArgs);
    const escaped = cmdLine.split(FB_VIA_BROWSER.SINGLE_QUOTE).join(FB_VIA_BROWSER.ESCAPED_SINGLE_QUOTE);
    if ((await runPowerShell(FB_VIA_BROWSER.win32CimCreateScript(escaped))) !== null) return undefined;
  }
  const child = spawn(executablePath, launchArgs, { detached: true, stdio: "ignore", windowsHide: false });
  child.once("error", () => undefined);
  child.unref();
  return child;
}

/** Chrome holds a lock in its profile folder while it runs; reading it costs nothing. */
async function lockHeld(profilePath: string): Promise<boolean> {
  if (!isWindows) return (await lockOwner(profilePath)) > 0;
  const lock = path.join(profilePath, CHROME_PROCESS.WINDOWS_LOCK);
  try {
    // Chrome does not share this file for writing, so opening it only succeeds when it was left behind.
    await (await fs.open(lock, "r+")).close();
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ENOENT";
  }
}
async function lockOwner(profilePath: string): Promise<number> {
  try {
    const pid = Number((await fs.readlink(path.join(profilePath, CHROME_PROCESS.UNIX_LOCK))).split("-").at(-1));
    process.kill(pid, 0);
    return pid;
  } catch {
    return 0;
  }
}

/** Browser process ids by profile folder, read from the real command lines. A null result means Windows did not answer. */
export async function findChromePids(profilePaths: readonly string[]): Promise<Map<string, number[]> | null> {
  const found = new Map<string, number[]>();
  if (!isWindows) {
    for (const profile of profilePaths) {
      const pid = await lockOwner(profile);
      if (pid) found.set(profile, [pid]);
    }
    return found;
  }
  const output = await runPowerShell(CHROME_PROCESS.LIST_SCRIPT);
  if (output === null) return null;
  // The last two folders are enough (the profile id is unique) and stay correct whatever letters the drive path has.
  const keys = profilePaths.map((profile) => [profile, path.join(path.basename(path.dirname(profile)), path.basename(profile)).toLowerCase()] as const);
  for (const line of output.split(/\r?\n/)) {
    const [pid, command = ""] = line.split("\t");
    const match = keys.find(([, key]) => command.toLowerCase().includes(key));
    if (match && Number(pid) > 0) found.set(match[0], [...(found.get(match[0]) ?? []), Number(pid)]);
  }
  return found;
}

/** The lock answers at once; when it says "closed" the process list has the last word. */
export async function isChromeProfileRunning(profilePath: string): Promise<boolean> {
  if (await lockHeld(profilePath)) return true;
  if (!isWindows) return false;
  const pids = await findChromePids([profilePath]);
  return Boolean(pids?.get(profilePath)?.length);
}

export async function waitForChromeProfile(profilePath: string, timeoutMs: number): Promise<boolean> {
  for (const started = Date.now(); Date.now() - started < timeoutMs; await delayAsync(CHROME_PROCESS.POLL_MS)) if (await lockHeld(profilePath)) return true;
  return isChromeProfileRunning(profilePath);
}

const stop = (pid: number, force: boolean) =>
  new Promise<void>((resolve) => {
    if (!isWindows) {
      try {
        process.kill(pid, force ? "SIGKILL" : "SIGTERM");
      } catch {}
      return resolve();
    }
    execFile("taskkill.exe", ["/PID", String(pid), "/T", ...(force ? ["/F"] : [])], { windowsHide: true }, () => resolve());
  });

/** Close the Chrome of this profile only: politely first so the sign-in is saved, by force when it does not react. */
export async function closeChromeProfile(profilePath: string): Promise<boolean> {
  for (const force of [false, true]) {
    const pids = (await findChromePids([profilePath]))?.get(profilePath) ?? [];
    if (!pids.length) return !(await lockHeld(profilePath));
    await Promise.all(pids.map((pid) => stop(pid, force)));
    for (const started = Date.now(); Date.now() - started < CHROME_PROCESS.CLOSE_WAIT_MS; await delayAsync(CHROME_PROCESS.POLL_MS)) if (!(await lockHeld(profilePath))) break;
  }
  return !(await isChromeProfileRunning(profilePath));
}
