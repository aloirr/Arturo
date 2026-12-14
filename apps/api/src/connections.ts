import { execFile } from "node:child_process";
import { isAbsolute } from "node:path";
import { homedir } from "node:os";
import type { Diagnostic } from "@arturo/contracts";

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
