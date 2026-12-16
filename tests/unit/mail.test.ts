import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { deliver } from "../../apps/api/src/delivery";
import { recipientId } from "../../apps/api/src/mail";

const config = {
  recipient: "conta@example.test",
  sender: "envio@example.test",
  apiKey: randomUUID(),
};
const code = String(randomInt(1000000)).padStart(6, "0");
const message = `${recipientId(config.recipient)} ${code}\n`;

test("RN-SEG-06 o remetente aceita somente o destinatário configurado e o texto fixo", async () => {
  let calls = 0;
  const post: typeof fetch = async (url, options) => {
    calls++;
    expect(url).toBe("https://api.resend.com/emails");
    expect(options?.redirect).toBe("error");
    const body = JSON.parse(String(options?.body));
    expect(body.to).toEqual([config.recipient]);
    expect(body.text.includes(code)).toBe(true);
    expect(body.text.includes(config.apiKey)).toBe(false);
    expect(body.subject.includes(code)).toBe(false);
    return Response.json({ id: randomUUID() });
  };
  for (const invalid of [
    `${recipientId("outra@example.test")} ${code}\n`,
    message + message,
    message.trim(),
    `${message}abc`,
    `${recipientId(config.recipient)} abcdef\n`,
  ]) {
    expect(await deliver(invalid, config, post)).toBe(false);
  }
  expect(calls).toBe(0);
  expect(await deliver(message, config, post)).toBe(true);
  expect(calls).toBe(1);
});
test("RN-SEG-06 o aceite exige resposta do provedor com identificador", async () => {
  for (const response of [Response.json({}, { status: 403 }), Response.json({})])
    expect(await deliver(message, config, async () => response)).toBe(false);
});
