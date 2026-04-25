import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workerDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(workerDir, "..");
const tokenFilePath = path.join(repoRoot, "deploy", "cloudflare-api-token.txt");
const tokenMarkdownPath = path.join(repoRoot, "deploy", "cloudflare-api-token.md");

function readTokenFile() {
  if (!existsSync(tokenFilePath)) {
    return "";
  }

  return readFileSync(tokenFilePath, "utf8").trim();
}

function readTokenMarkdown() {
  if (!existsSync(tokenMarkdownPath)) {
    return "";
  }

  const raw = readFileSync(tokenMarkdownPath, "utf8");
  const match = raw.match(/cf[a-z0-9_:-]+/i);
  return match?.[0]?.trim() || "";
}

function resolveToken() {
  return (
    process.env.CLOUDFLARE_API_TOKEN?.trim() ||
    process.env.CF_API_TOKEN?.trim() ||
    readTokenFile() ||
    readTokenMarkdown()
  );
}

const token = resolveToken();
const args = process.argv.slice(2);

if (args.length === 0) {
  console.error("Usage: node scripts/wrangler-with-token.mjs <wrangler args...>");
  process.exit(1);
}

if (!token) {
  console.error("Missing Cloudflare API token.");
  console.error("Provide CLOUDFLARE_API_TOKEN in the environment, or create:");
  console.error(`  ${tokenFilePath}`);
  console.error(`  ${tokenMarkdownPath}`);
  console.error("You can start from deploy/cloudflare-api-token.txt.example.");
  process.exit(1);
}

const child = process.platform === "win32"
  ? spawn("cmd.exe", ["/d", "/s", "/c", "npx", "wrangler", ...args], {
      cwd: workerDir,
      stdio: "inherit",
      env: {
        ...process.env,
        CLOUDFLARE_API_TOKEN: token
      }
    })
  : spawn("npx", ["wrangler", ...args], {
      cwd: workerDir,
      stdio: "inherit",
      env: {
        ...process.env,
        CLOUDFLARE_API_TOKEN: token
      }
    });

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
