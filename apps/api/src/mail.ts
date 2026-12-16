import { createHash } from "node:crypto";
import { createConnection } from "node:net";

export type Deliver = (address: string, code: string) => Promise<void>;
export const recipientId = (address: string) => createHash("sha256").update(address).digest("hex");

// O serviço web só conhece o socket local. Nenhum endereço ou conteúdo livre cruza o socket.
export function mailSocket(path = "/run/arturo-mail/confirm.sock"): Deliver {
  return (address, code) =>
    new Promise<void>((resolve, reject) => {
      const socket = createConnection({ path });
      const fail = () => {
        socket.destroy();
        reject(Error("Confirmação indisponível."));
      };
      let response = "";
      socket.setTimeout(9000, fail);
      socket.on("error", fail);
      socket.on("connect", () => socket.end(`${recipientId(address)} ${code}\n`));
      socket.on("data", (chunk) => {
        response += chunk.toString();
        if (response.length > 3) fail();
      });
      socket.on("end", () => (response === "OK\n" ? resolve() : fail()));
    });
}
