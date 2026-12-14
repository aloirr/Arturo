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

export const credentials = z.strictObject({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_.-]{2,31}$/),
  password: z
    .string()
    .min(12)
    .max(128)
    .regex(/\p{L}/u)
    .regex(/[^\p{L}\p{N}\s]/u),
});
export const projectName = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[^\p{Cc}]+$/u);
export const newProject = z.strictObject({ name: projectName });
export const taskId = z.uuid();
export const newTask = request.extend({
  id: taskId,
  project: projectName,
  attachment: z.string().max(255).optional(),
});
export type Task = Omit<z.infer<typeof newTask>, "route"> & {
  progress: number;
  paused: boolean;
  createdAt?: string;
};
export type Workspace = { username: string; projects: string[]; jobs: Task[] };

export const diagnostic = z.strictObject({
  status: z.enum(["disabled", "chatgpt", "other", "signedOut", "unavailable", "unknown"]),
  execution: z.literal(false),
  quota: z.null(),
});
export type Diagnostic = z.infer<typeof diagnostic>;
export const checkConnection = z.strictObject({});
