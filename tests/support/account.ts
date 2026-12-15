import { randomUUID } from "node:crypto";

export function testAccount(username: string) {
  // Mesmo um UUID sem letras deve atender ao contrato da conta local.
  return { username, password: `T!${randomUUID()}` };
}
