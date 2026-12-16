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

export * from "./access";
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
  email?: string;
  projects: string[];
  jobs: Task[];
  maestro?: Saved | null;
};

const simulationMaxMiB = 1;
export const simulationMaxBytes = simulationMaxMiB * 1024 * 1024;
export const simulationLimit = 200;
export const simulationSizeWarning = `A cópia ultrapassa o limite de ${simulationMaxMiB} MiB.`;
export const simulationLimitsNotice = `Até ${simulationLimit} projetos e ${simulationLimit} tarefas em ${simulationMaxMiB} MiB.`;
export const simulationAgents = { Automático: "ChatGPT", Econômico: "Gemini" } as const;
const simulationFormat = { formato: "arturo-simulacoes", versao: 1 } as const;

// Recuse listas grandes antes de validar cada item ou gerar um erro por posição.
function limitedList<T extends z.ZodType>(schema: T, max = simulationLimit) {
  return z.preprocess(
    (value) => (Array.isArray(value) && value.length > max ? null : value),
    schema,
  );
}

const simulatedJob = z
  .strictObject({
    project: projectName,
    prompt: request.shape.prompt,
    agents: limitedList(request.shape.agents, 3),
    mode: request.shape.mode,
    progress: z.int().min(0).max(100),
  })
  .refine(({ mode, agents }) => {
    if (mode === "Equipe de agentes") return agents.length === 3;
    if (agents.length !== 1) return false;
    return mode === "Manual" || agents[0] === simulationAgents[mode];
  });

const simulationFile = z
  .strictObject({
    formato: z.literal(simulationFormat.formato),
    versao: z.literal(simulationFormat.versao),
    projects: limitedList(z.array(projectName).min(1)),
    jobs: limitedList(z.array(simulatedJob)),
  })
  .refine(({ projects, jobs }) => {
    const names = new Set(projects);
    return names.size === projects.length && jobs.every((job) => names.has(job.project));
  });

function checkSimulationSize(text: string, reserve = 0) {
  if (
    text.length + reserve > simulationMaxBytes ||
    new TextEncoder().encode(text).length + reserve > simulationMaxBytes
  )
    throw Error(
      reserve
        ? `A cópia precisa caber em ${simulationMaxMiB} MiB mesmo com todas as tarefas concluídas.`
        : simulationSizeWarning,
    );
}

function compactSimulation(file: z.infer<typeof simulationFile>) {
  const text = JSON.stringify(file);
  // Cada dígito adicional até 100 ocupa um byte. A reserva usa a cópia compacta, sem a
  // indentação do arquivo recebido, e mantém o progresso atual no arquivo salvo.
  const reserve = file.jobs.reduce((sum, job) => sum + 3 - String(job.progress).length, 0);
  checkSimulationSize(text, reserve);
  return text;
}

export function saveSimulations(projects: readonly string[], jobs: readonly Task[]): string {
  const own = jobs.filter((job) => job.id !== "demo");
  if (projects.length > simulationLimit)
    throw Error(`A cópia já atingiu o limite de ${simulationLimit} projetos.`);
  if (own.length > simulationLimit)
    throw Error(`A cópia já atingiu o limite de ${simulationLimit} tarefas.`);
  const result = simulationFile.safeParse({
    ...simulationFormat,
    projects,
    jobs: own.map(({ project, prompt, agents, mode, progress }) => ({
      project,
      prompt,
      agents,
      mode,
      progress,
    })),
  });
  if (!result.success) throw Error("Confira os projetos e as simulações antes de salvar.");
  return compactSimulation(result.data);
}

export function readSimulations(text: string): Pick<Workspace, "projects" | "jobs"> {
  checkSimulationSize(text);
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw Error("Arquivo JSON inválido. Escolha uma cópia das simulações do Arturo.");
  }
  const result = simulationFile.safeParse(input);
  if (!result.success) throw Error("Cópia de simulações inválida ou incompatível com esta versão.");
  compactSimulation(result.data);
  const { projects, jobs } = result.data;
  return {
    projects,
    // Índices exclusivos na aba vazia, separados dos IDs numéricos de novas tarefas.
    jobs: jobs.map((job, index) => ({
      ...job,
      id: `restored-${index}`,
      paused: job.progress < 100,
    })),
  };
}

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
