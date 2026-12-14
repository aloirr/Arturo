import { z } from "zod";
export const providers = ["Claude", "ChatGPT", "Gemini"] as const;
export const catalog = [
  ...providers,
  "Grok",
  "DeepSeek",
  "Manus",
  "Mistral",
  "Perplexity",
] as const;
export const agent = z.enum(catalog);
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
  orchestration?: { profile: string; models: string[] };
};
export type Workspace = {
  username: string;
  projects: string[];
  jobs: Task[];
  maestro?: Saved | null;
};

export const diagnostic = z.strictObject({
  status: z.enum(["disabled", "chatgpt", "other", "signedOut", "unavailable", "unknown"]),
  execution: z.literal(false),
  quota: z.null(),
});
export type Diagnostic = z.infer<typeof diagnostic>;
export const checkConnection = z.strictObject({});

export const modelOptions = {
  ChatGPT: ["GPT-6.3 Astra", "GPT-6.2 Sol", "GPT-6 Luna"],
  Claude: ["Opus 5.5", "Sonnet 5.5", "Haiku 5.5"],
  Gemini: ["Gemini 4 Carbon", "Gemini 4 Neon", "Gemini 4 Hydrogen"],
  Grok: ["Grok 4.7", "Grok 4.6"],
  DeepSeek: ["DeepSeek V4 Pro", "DeepSeek Flash"],
  Manus: ["Padrão do Manus"],
  Mistral: ["Mistral Large 4", "Mistral Small 4"],
  Perplexity: ["Sonar", "GLM 5.3"],
} satisfies Record<Agent, string[]>;
export const profileNames = [
  "Desenvolver um software",
  "Criação e manutenção de branding",
  "Consultoria acadêmica",
  "Consultoria jurídica",
  "Projeto de negócio",
  "Análise de dados",
  "Marketing e conteúdo",
  "Pesquisa de mercado",
  "Operações e processos",
] as const;
export const accountId = z.union([z.literal("default"), z.uuid()]);
export const preferences = z.strictObject({
  profile: z.enum(profileNames),
  primary: z.union([z.literal("auto"), accountId]),
  models: z
    .record(agent, z.string())
    .refine((record) =>
      catalog.every((a) => record[a] === "Automático" || modelOptions[a].includes(record[a])),
    ),
});
export type Preferences = z.infer<typeof preferences>;
export const maestroAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("list") }),
  z.strictObject({
    action: z.literal("add"),
    provider: agent,
    label: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .regex(/^[\p{L}\p{N} ._-]+$/u),
  }),
  z.strictObject({ action: z.literal("remove"), id: z.uuid() }),
  z.strictObject({ action: z.literal("check"), id: accountId }),
  z.strictObject({ action: z.literal("save"), preferences, account: accountId }),
]);
export type MaestroAction = z.infer<typeof maestroAction>;
export type Link = { id: string; provider: Agent; label: string };
export type Saved = { preferences: Preferences; account: string; provider: Agent };
export type MaestroState = {
  accounts: Link[];
  enabled: Agent[];
  saved: Saved | null;
  verified?: string;
};

export const localWork = z.strictObject({
  id: taskId,
  project: projectName,
  route: z.literal("offline"),
  prompt: z.string().trim().min(1).max(1600),
  mode: z.enum(["direct", "team"]),
  memory: z.boolean(),
  approval: z.boolean(),
  schedule: z.iso
    .datetime()
    .refine((value) => !value.startsWith("0000-") && Number.isFinite(Date.parse(value)))
    .nullable(),
});
export const studioAction = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("read"),
    project: projectName,
    watch: z.array(taskId).min(1).max(32).optional(),
  }),
  z.strictObject({
    action: z.literal("note"),
    project: projectName,
    text: z.string().trim().max(2000),
    revision: z.number().int().nonnegative(),
  }),
  z.strictObject({ action: z.literal("create"), work: localWork }),
  z.strictObject({
    action: z.literal("control"),
    project: projectName,
    id: taskId,
    operation: z.enum(["pause", "resume", "cancel", "approve"]),
  }),
]);
export type StudioAction = z.infer<typeof studioAction>;
export type LocalWork = z.infer<typeof localWork>;
export type Phase = "queued" | "running" | "paused" | "review" | "failed" | "done" | "cancelled";
export type Piece = { role: string; body: string; engine: string; finished?: string };
export type Run = LocalWork & {
  phase: Phase;
  created: string;
  context: string;
  profile?: string;
  pieces: Piece[];
  log: { at: string; event: string }[];
};
export type Studio = {
  engine: string | null;
  project: string;
  note: string;
  revision: number;
  runs: Run[];
};
