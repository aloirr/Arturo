import { codeMinutes, email } from "@arturo/contracts";
import { recipientId } from "./mail";

type Config = { recipient: string; sender: string; apiKey: string };
export async function deliver(message: string, config: Config, post = fetch) {
  const match = /^([0-9a-f]{64}) ([0-9]{6})\n$/.exec(message);
  const to = email.safeParse(config.recipient);
  const from = email.safeParse(config.sender);
  if (
    !match ||
    !to.success ||
    !from.success ||
    recipientId(to.data) !== match[1] ||
    !/^[\x21-\x7e]{10,256}$/.test(config.apiKey)
  )
    return false;
  const response = await post("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(6500),
    body: JSON.stringify({
      from: `Arturo <${from.data}>`,
      to: [to.data],
      subject: "Confirme seu primeiro acesso ao Arturo",
      text: [
        `Seu código de confirmação é ${match[2]}.`,
        `Ele vale por ${codeMinutes} minutos. Digite-o na tela em que você criou a senha.`,
        "Não compartilhe o código. Se você não iniciou o cadastro, ignore esta mensagem.",
      ].join("\n\n"),
    }),
  });
  if (!response.ok) return false;
  const body = (await response.json()) as { id?: unknown };
  return typeof body.id === "string" && body.id.length > 0;
}
