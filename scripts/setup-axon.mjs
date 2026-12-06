import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const binDir = path.join(root, ".standard-ui", "axon", "bin");
const output = path.join(binDir, process.platform === "win32" ? "axon.exe" : "axon");
const source = process.env.AXON_SOURCE_DIR?.trim();
const axonRevision = "7a1f91ce2daa08f12c2e648ada0df9d9a5406147";

await mkdir(binDir, { recursive: true });

const command = "go";
const args = source
  ? ["build", "-o", output, "./cmd/axon"]
  : ["install", `github.com/atakang7/axon/v2/cmd/axon@${axonRevision}`];
const env = source ? process.env : { ...process.env, GOBIN: binDir };
const cwd = source ? path.resolve(source) : root;

console.log(source ? `Building Axon from ${cwd}` : `Installing Axon ${axonRevision.slice(0, 12)}`);
const child = spawn(command, args, { cwd, env, stdio: "inherit", windowsHide: true });
child.on("error", (error) => {
  console.error(`Unable to start Go: ${error.message}`);
  process.exitCode = 1;
});
child.on("exit", (code) => {
  if (code !== 0) process.exitCode = code ?? 1;
  else console.log(`Axon installed at ${output}`);
});
