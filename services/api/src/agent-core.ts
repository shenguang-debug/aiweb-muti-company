import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { AppError } from "./errors.ts";
import { findRepoRoot } from "./root.ts";

export type AgentDraft = { action: string; step: string; fields: Array<{ key: string; label: string; value: string; source: "model" | "human" | "empty" }> };

export function runAgentCore(input: { text: string; step: string; excerpts: Array<{ name: string; excerpt: string }>; audience: "customer" | "employee" }): Promise<{ reply: string; draft: AgentDraft | null }> {
  const root = findRepoRoot();
  const executable = hermesExecutable(root);
  const payload = JSON.stringify({
    text: input.text,
    step: input.step,
    excerpts: input.excerpts,
    audience: input.audience,
    contextLimitTokens: input.audience === "customer" ? 65_536 : 262_144,
    sandboxScript: path.join(root, "infrastructure", "sandbox", "check-draft.mjs"),
    readEnv: true,
  });
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ["run"], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new AppError(504, "agent_core_timeout", "Rust Agent 核心超时"));
    }, 90_000);
    child.on("error", () => {
      clearTimeout(timer);
      reject(new AppError(503, "agent_core_missing", "未找到 Rust Agent 核心"));
    });
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        const detail = Buffer.concat(stderr).toString("utf8").trim().slice(0, 180);
        reject(new AppError(502, "agent_core_failed", detail || "Rust Agent 核心没有返回结果"));
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(stdout).toString("utf8")) as { reply?: string; draft?: AgentDraft | null };
        if (!parsed.reply) {
          reject(new AppError(502, "agent_core_failed", "Rust Agent 核心没有返回结果"));
          return;
        }
        resolve({ reply: parsed.reply, draft: parsed.draft ?? null });
      } catch {
        reject(new AppError(502, "agent_core_failed", "Rust Agent 核心输出无法解析"));
      }
    });
    child.stdin.end(payload);
  });
}

function hermesExecutable(root: string): string {
  const name = process.platform === "win32" ? "hermes-agent.exe" : "hermes-agent";
  const release = path.join(root, "agents", "hermes", "target", "release", name);
  const debug = path.join(root, "agents", "hermes", "target", "debug", name);
  if (fs.existsSync(release)) return release;
  if (fs.existsSync(debug)) return debug;
  throw new AppError(503, "agent_core_missing", "未找到 Rust Agent 核心。请先构建 agents/hermes。");
}
