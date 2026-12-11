import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const binDir = path.join(root, ".standard-ui", "axon", "bin");
const output = path.join(binDir, process.platform === "win32" ? "axon.exe" : "axon");
const source = process.env.AXON_SOURCE_DIR?.trim();
// Track the newest Axon commit; standard-ui depends on its latest API.
const axonRevision = process.env.AXON_VERSION?.trim() || "main";

await mkdir(binDir, { recursive: true });

const command = "go";
const args = source
  ? ["build", "-o", output, "./cmd/axon"]
  : ["install", `github.com/atakang7/axon/v2/cmd/axon@${axonRevision}`];
const env = source ? process.env : { ...process.env, GOBIN: binDir, GOPROXY: "direct" };
const cwd = source ? path.resolve(source) : root;

console.log(source ? `Building Axon from ${cwd}` : `Installing Axon @${axonRevision}`);
const child = spawn(command, args, { cwd, env, stdio: "inherit", windowsHide: true });
child.on("error", (error) => {
  // Missing Go should not block the UI; Axon features stay unavailable until installed.
  console.warn(`Skipping Axon install, Go not found: ${error.message}`);
});
child.on("exit", (code) => {
  if (code !== 0) process.exitCode = code ?? 1;
  else console.log(`Axon installed at ${output}`);
});
