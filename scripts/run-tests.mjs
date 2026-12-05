import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const testDist = path.join(root, ".test-dist");

function cleanup() {
  fs.rmSync(testDist, { recursive: true, force: true });
}

cleanup();

try {
  const tscScript = path.join(root, "node_modules", "typescript", "bin", "tsc");
  execFileSync(process.execPath, [tscScript, "-p", "tsconfig.test.json"], {
    stdio: "inherit",
  });

  execFileSync(
    process.execPath,
    [
      "--require",
      "./scripts/register-alias.cjs",
      "--test",
      ".test-dist/tests/audit-engine.test.js",
      ".test-dist/tests/extractor-and-api.test.js",
    ],
    { stdio: "inherit" }
  );
} finally {
  cleanup();
}
