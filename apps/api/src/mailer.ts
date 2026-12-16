import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { deliver } from "./delivery";

// Uma conexão por instância (systemd Accept=yes). Entrada e saída pertencem ao socket.
async function run() {
  const directory = process.env.CREDENTIALS_DIRECTORY;
  if (!directory) return false;
  let message = "";
  for await (const chunk of process.stdin) {
    message += chunk.toString("utf8");
    if (message.length > 72) return false;
  }
  const value = async (name: string) => (await readFile(join(directory, name), "utf8")).trim();
  return deliver(message, {
    recipient: await value("recipient"),
    sender: await value("sender"),
    apiKey: await value("resend"),
  });
}
const sent = await run().catch(() => false);
process.stdout.write(sent ? "OK\n" : "NO\n");
