import { execFile } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const execFileAsync = promisify(execFile);

const RESULT_FILE = path.join("C:", "Users", "Public", "standard-ui-folder-pick.txt");
const TASK_NAME = "Standard UI Folder Picker";

async function runPickInUserSession(scriptPath: string, title: string, initial: string): Promise<string | null> {
  // Session 0 (SYSTEM services) cannot show UI, so launch the dialog in the
  // interactive user session via a registered helper task (created once with
  // elevation — never delete it from here, the service CAN delete it) and read
  // its result file.
  try {
    await execFileAsync("cmd.exe", ["/c", `del /q "${RESULT_FILE}"`]);
  } catch {
    // no stale result
  }

  const PARAMS_FILE = path.join("C:", "Users", "Public", "standard-ui-folder-pick-params.json");
  await (await import("node:fs/promises")).writeFile(PARAMS_FILE, JSON.stringify({ title, initial, outFile: RESULT_FILE }), "utf8");
  await execFileAsync("schtasks.exe", ["/run", "/tn", TASK_NAME]);

  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const stdout = (await execFileAsync("cmd.exe", ["/c", `type "${RESULT_FILE}"`])).stdout;
      const selected = stdout.trim();
      if (selected) {
        return selected;
      }
    } catch {
      // result file not written yet
    }
  }
  return null;
}

async function pickFolderPath(): Promise<string | null> {
  if (process.platform === "win32") {
    const scriptPath = path.resolve(process.cwd(), "scripts", "pick-folder.ps1");
    const sessionName = process.env.SESSIONNAME ?? "";
    const userName = process.env.USERNAME ?? "";
    const isServiceAccount = /Services/i.test(sessionName) || /SYSTEM/i.test(userName);
    if (isServiceAccount) {
      return runPickInUserSession(scriptPath, "Choose a project folder", homedir());
    }
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-STA",
        "-WindowStyle",
        "Hidden",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptPath,
        "-Title",
        "Choose a project folder",
        "-InitialDirectory",
        homedir(),
        "-OutFile",
        RESULT_FILE,
      ],
      { timeout: 120_000, windowsHide: true }
    );
    const selected = stdout.trim();
    return selected || null;
  }

  if (process.platform === "darwin") {
    try {
      const { stdout } = await execFileAsync(
        "osascript",
        ["-e", 'POSIX path of (choose folder with prompt "Choose a project folder")'],
        { timeout: 120_000 }
      );
      return stdout.trim() || null;
    } catch {
      return null;
    }
  }

  try {
    const { stdout } = await execFileAsync(
      "zenity",
      ["--file-selection", "--directory", "--title=Choose a project folder"],
      { timeout: 120_000 }
    );
    return stdout.trim() || null;
  } catch {
    throw new Error("Folder picker is unavailable in this environment.");
  }
}

export async function POST() {
  try {
    const selectedPath = await pickFolderPath();
    if (!selectedPath) {
      return NextResponse.json({ cancelled: true });
    }
    return NextResponse.json({ path: selectedPath, cancelled: false });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to open folder picker." },
      { status: 500 }
    );
  }
}
