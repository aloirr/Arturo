import { spawn } from "node:child_process";
import { access, constants, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
export type Engine = {
  name: string;
  generate: (
    text: string,
    onText: (fragment: string) => void,
    signal: AbortSignal,
  ) => Promise<void>;
};
export const modelHash = "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db";
export async function localEngine(
  folder = join(homedir(), ".local/share/arturo/engine"),
): Promise<Engine | undefined> {
  if (process.platform !== "linux" || !isAbsolute(folder)) return;
  const python = join(folder, "venv/bin/python");
  const model = join(folder, "model.gguf");
  try {
    await access(python, constants.X_OK);
    if ((await stat(model)).size !== 491400032) return;
  } catch {
    return;
  }
  return {
    name: "Qwen2.5 · 0.5B",
    generate(text, onText, signal) {
      return new Promise<void>((resolve, reject) => {
        if (signal.aborted) return reject(new Error("Interrompida"));
        const proc = spawn(
          python,
          ["-I", "-B", fileURLToPath(new URL("./engine.py", import.meta.url)), model, modelHash],
          {
            shell: false,
            cwd: "/",
            stdio: ["pipe", "pipe", "ignore"],
            timeout: 120000,
            killSignal: "SIGKILL",
            env: {
              LANG: "C.UTF-8",
              OPENBLAS_NUM_THREADS: "1",
              OMP_NUM_THREADS: "2",
              PATH: "/usr/bin:/bin",
            },
          },
        );
        const stop = () => {
          proc.kill("SIGKILL");
        };
        signal.addEventListener("abort", stop, { once: true });
        proc.on("error", () => reject(new Error("Processo indisponível")));
        proc.stdin.on("error", stop);
        let length = 0;
        proc.stdout.setEncoding("utf8");
        proc.stdout.on("data", (fragment: string) => {
          length += fragment.length;
          if (length > 8192) stop();
          else if (!signal.aborted) onText(fragment);
        });
        proc.once("close", (code) => {
          signal.removeEventListener("abort", stop);
          if (code !== 0 || !length || length > 8192 || signal.aborted)
            reject(new Error("Etapa interrompida"));
          else resolve();
        });
        proc.stdin.end(JSON.stringify({ text }));
      });
    },
  };
}
