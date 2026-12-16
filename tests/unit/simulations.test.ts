import { expect, test } from "vitest";
import {
  readSimulations,
  saveSimulations,
  simulationLimit,
  simulationMaxBytes,
  type Task,
} from "../../packages/contracts/src";

const projects = ["Estoque", "Pesquisa", "Projeto vazio"];
const pedido = {
  project: projects[0],
  prompt: "Revisão de estoque",
  mode: "Manual" as const,
  agents: ["Claude" as const],
  progress: 64,
};
const file = { formato: "arturo-simulacoes", versao: 1, projects, jobs: [pedido] };
const tarefa: Task = {
  ...pedido,
  id: "identificador-antigo",
  paused: false,
  attachment: "orcamento.txt",
  createdAt: "2026-12-01T10:00:00Z",
  orchestration: { profile: "perfil local", models: ["modelo"] },
};

test("RF-24 preserva ordem, projetos vazios e pedidos iguais sem exportar anexos nem IDs", () => {
  const tasks = [{ ...tarefa, id: "demo" }, tarefa, { ...tarefa, id: "outra", progress: 100 }];
  const text = saveSimulations(projects, tasks);
  expect(JSON.parse(text)).toEqual({ ...file, jobs: [pedido, { ...pedido, progress: 100 }] });
  const restored = readSimulations(text);
  expect(restored.projects).toEqual(projects);
  expect(restored.jobs.map((job) => [job.paused, job.progress])).toEqual([
    [true, 64],
    [false, 100],
  ]);
  expect(new Set(restored.jobs.map((job) => job.id)).size).toBe(2);
  expect(saveSimulations(restored.projects, restored.jobs)).toBe(text);
  expect(readSimulations(saveSimulations(projects, [])).jobs).toEqual([]);
});

test.each([
  ["Equipe de agentes", ["Claude", "Gemini", "ChatGPT"]],
  ["Automático", ["ChatGPT"]],
  ["Manual", ["Perplexity"]],
  ["Econômico", ["Gemini"]],
] as const)("RF-24 recupera o modo %s sem iniciar nenhuma tarefa", (mode, agents) => {
  const job = { ...pedido, mode, agents, progress: 0 };
  const { jobs } = readSimulations(JSON.stringify({ ...file, jobs: [job] }));
  expect(jobs[0]).toMatchObject({ ...job, paused: true });
});

test("RN-SEG-04 rejeita o arquivo inteiro e mantém os dados fora do erro", () => {
  const particular = "conteúdo de teste privado";
  const fields = [
    { project: "Ausente" },
    { progress: -1 },
    { progress: 101 },
    { progress: 0.5 },
    { paused: false },
    { prompt: " " },
    { prompt: "x".repeat(4001) },
    { mode: "Automático" },
    { mode: "Econômico" },
    { mode: "Equipe de agentes" },
    { agents: ["Claude", "Gemini"] },
    { agents: ["Desconhecido"] },
    { attachment: "arquivo.txt" },
    { route: "paid" },
    { id: "demo" },
    { orchestration: {} },
  ];
  const invalid = [
    {},
    null,
    { ...file, formato: "externo" },
    { ...file, versao: 2 },
    { ...file, username: particular },
    { ...file, projects: [] },
    { ...file, projects: [...projects, " Estoque "] },
    { ...file, projects: ["\n"] },
    { ...file, projects: [projects[0], "Inventário\tSul"] },
    { ...file, projects: [projects[0], "x".repeat(49)] },
    ...fields.map((field) => ({
      ...file,
      jobs: [pedido, { ...pedido, prompt: particular, ...field }],
    })),
  ];
  for (const input of ["{", ...invalid.map((v) => JSON.stringify(v))]) {
    expect(() => readSimulations(input)).toThrow(
      /^(?![\s\S]*conteúdo de teste privado).*(inválid|incompatível)/,
    );
  }
});

test("RN-SEG-04 usa o tamanho em bytes e respeita os limites simétricos de quantidade", () => {
  const names = Array.from({ length: simulationLimit }, (_, i) =>
    i ? `Projeto ${i}` : projects[0],
  );
  const tasks = names.map((_, i) => ({ ...tarefa, id: String(i) }));
  const limit = saveSimulations(names, tasks);
  const exact = limit + " ".repeat(simulationMaxBytes - new TextEncoder().encode(limit).length);
  expect(readSimulations(exact).jobs).toHaveLength(200);
  expect(() => readSimulations(`${exact.slice(0, -1)}é`)).toThrow(/1 MiB/);
  const large = tasks.map((t) => ({ ...t, prompt: "á".repeat(4000) }));
  expect(() => saveSimulations(names, large)).toThrow(/1 MiB/);
  expect(() => saveSimulations([...names, "Extra"], tasks)).toThrow(/200 projetos/);
  expect(() => saveSimulations(names, [...tasks, tarefa])).toThrow(/200 tarefas/);
  for (const extra of [{ projects: [...names, "Extra"] }, { jobs: Array(201).fill(pedido) }]) {
    expect(() => readSimulations(JSON.stringify({ ...file, ...extra }))).toThrow();
  }
});

test("RF-24 reserva os bytes de todos os progressos até 100% no JSON compacto", () => {
  const jobs = Array.from({ length: simulationLimit }, () => ({
    ...pedido,
    prompt: "",
    progress: 100,
  }));
  const compact = () => JSON.stringify({ ...file, jobs });
  const available = simulationMaxBytes - Buffer.byteLength(compact());
  for (const [i, job] of jobs.entries()) {
    const bytes = Math.floor(available / jobs.length) + Number(i < available % jobs.length);
    job.prompt = "á".repeat(Math.floor(bytes / 2)) + "x".repeat(bytes % 2);
  }

  // De 0 a 100 faltam dois dígitos e de 99 a 100 falta um.
  jobs[0].progress = 0;
  jobs[1].progress = 99;
  const restored = readSimulations(compact());
  const current = saveSimulations(projects, restored.jobs);
  expect(Buffer.byteLength(current)).toBe(simulationMaxBytes - 3);
  const complete = saveSimulations(
    projects,
    restored.jobs.map((job) => ({ ...job, progress: 100 })),
  );
  expect(Buffer.byteLength(complete)).toBe(simulationMaxBytes);
  expect(readSimulations(complete).jobs.every((job) => job.progress === 100 && !job.paused)).toBe(
    true,
  );

  for (const extra of ["x", "xxx"]) {
    jobs[0].prompt = restored.jobs[0].prompt + extra;
    expect(Buffer.byteLength(compact())).toBe(simulationMaxBytes - 3 + extra.length);
    expect(() => readSimulations(compact())).toThrow(/1 MiB/);
    const tooLarge = [{ ...restored.jobs[0], prompt: jobs[0].prompt }, ...restored.jobs.slice(1)];
    expect(() => saveSimulations(projects, tooLarge)).toThrow(/1 MiB/);
  }
});
