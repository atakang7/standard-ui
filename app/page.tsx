import { readFileSync } from "node:fs";
import path from "node:path";
import pkg from "../package.json";
import { Shell } from "../components/shell";

export const dynamic = "force-dynamic";

function readBuildId(): string {
  try {
    return readFileSync(path.join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim();
  } catch {
    return "";
  }
}

export default function Page() {
  const build = readBuildId();
  const version = `v${pkg.version}`;
  return <Shell oaiVersion={version} oaiBuild={build} />;
}
