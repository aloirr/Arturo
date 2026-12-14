import { execFile } from "node:child_process";
import { isAbsolute, join } from "node:path";
import { homedir } from "node:os";
import type { Diagnostic, Link } from "@arturo/contracts";

type Status = Diagnostic["status"];
export type Probe = { username: string; check: () => Promise<Status> };

// O texto da CLI pode conter parte de uma chave. Nunca devolva ou registre a saída.
export function classify(code: number | string | null, output: string): Status {
  const line = output.trim();
  if (code === 0 && line === "Logged in using ChatGPT") return "chatgpt";
  if (code === 1 && line === "Not logged in") return "signedOut";
  if (code === 0 && /^(API key configured - |Logged in using )/.test(line)) return "other";
  return code === 0 ? "unknown" : "unavailable";
}

export function configuredProbe(env: NodeJS.ProcessEnv): Probe | undefined {
  const binary = env.ARTURO_CODEX_BIN;
  const username = env.ARTURO_CODEX_USER;
  if (!binary || !isAbsolute(binary) || !username || env.CODEX_CI || env.CODEX_THREAD_ID || env.CI)
    return;
  const home = homedir();
  return {
    username,
    check: () =>
      new Promise<Status>((resolve) => {
        execFile(
          binary,
          ["login", "status"],
          {
            shell: false,
            cwd: home,
            timeout: 5000,
            killSignal: "SIGKILL",
            maxBuffer: 4096,
            env: { HOME: home, PATH: "/usr/local/bin:/usr/bin:/bin", LANG: "C" },
          },
          (err, stdout, stderr) => {
            resolve(classify(err ? (err.code ?? null) : 0, [stdout, stderr].join("\n")));
          },
        );
      }),
  };
}

export type AccountProbe = {
  username: string;
  enabled: Link["provider"][];
  check: (account: Link) => Promise<boolean>;
};

export function claudeSignedIn(code: number, output: string, dir: string) {
  if (code !== 0) return false;
  try {
    const data = JSON.parse(output);
    return (
      data.loggedIn === true &&
      data.authMethod === "claude.ai" &&
      data.configDirectory === dir &&
      (data.loginExpiresAt == null || Date.parse(data.loginExpiresAt) > Date.now())
    );
  } catch {
    return false;
  }
}

export function accountProbe(env: NodeJS.ProcessEnv): AccountProbe | undefined {
  const username = env.ARTURO_MAESTRO_USER ?? env.ARTURO_CODEX_USER;
  if (!username || env.CI || env.CODEX_THREAD_ID || env.CODEX_CI) return;
  const bins = { ChatGPT: env.ARTURO_CODEX_BIN, Claude: env.ARTURO_CLAUDE_BIN };
  const enabled = (["ChatGPT", "Claude"] as const).filter((a) => isAbsolute(bins[a] ?? ""));
  const home = homedir();
  return {
    username,
    enabled,
    async check({ provider, id }) {
      if (
        (provider !== "ChatGPT" && provider !== "Claude") ||
        !enabled.includes(provider) ||
        !/^[0-9a-f-]{36}$/.test(id)
      )
        return false;
      const binary = bins[provider];
      if (!binary) return false;
      const dir = join(home, ".local/share/arturo/profiles", id);
      const claude = provider === "Claude";
      return new Promise<boolean>((done) => {
        execFile(
          binary,
          claude ? ["auth", "status"] : ["login", "status"],
          {
            cwd: home,
            shell: false,
            timeout: 5000,
            killSignal: "SIGKILL",
            maxBuffer: 8192,
            env: {
              HOME: home,
              LANG: "C",
              PATH: "/usr/local/bin:/usr/bin:/bin",
              [claude ? "CLAUDE_CONFIG_DIR" : "CODEX_HOME"]: dir,
            },
          },
          (err, out, warning) => {
            if (err) return done(false);
            done(
              claude
                ? claudeSignedIn(0, out, dir)
                : classify(0, [out, warning].join("\n")) === "chatgpt",
            );
          },
        );
      });
    },
  };
}
