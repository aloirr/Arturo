import { z } from "zod";
export const providers = ["Claude", "ChatGPT", "Gemini"] as const;
export const agent = z.enum(providers);
export type Agent = z.infer<typeof agent>;
export const modes = ["Equipe de agentes", "Automático", "Manual", "Econômico"] as const;
export const request = z.strictObject({
  prompt: z.string().trim().min(1).max(4000),
  mode: z.enum(modes),
  agents: z.array(agent).min(1).max(3),
  route: z.enum(["simulator", "subscription", "paid", "unknown"]),
});
export type Request = z.infer<typeof request>;
