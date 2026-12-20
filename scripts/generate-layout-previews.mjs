import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const renderer = fileURLToPath(new URL("./generate-layout-preview-pngs.ps1", import.meta.url));
execFileSync(process.platform === "win32" ? "powershell.exe" : "pwsh", ["-NoProfile", "-File", renderer], { stdio: "inherit" });
