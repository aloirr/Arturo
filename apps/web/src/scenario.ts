import { providers, modes, type Agent, type Request } from "@arturo/contracts";
export type Job = {
  id: string;
  prompt: string;
  project: string;
  progress: number;
  paused: boolean;
  agents: Agent[];
  mode: Request["mode"];
  attachment?: string;
};
export const projects = ["Gestão financeira", "Loja virtual", "Portal do cliente"];
export const example: Job = {
  id: "demo",
  prompt: "Dashboard financeiro",
  project: projects[0],
  progress: 58,
  paused: true,
  agents: [...providers],
  mode: modes[0],
};
export const stages = ["Planejamento", "Desenvolvimento", "Revisão e testes"];
export const defaults = {
  "Troca automática": true,
  "Memória compartilhada": true,
  "Aprovar ações sensíveis": true,
};
export function getTeam(mode: Request["mode"], team: Agent[], manual: Agent): Agent[] {
  if (mode === "Manual") return [manual];
  if (mode === "Econômico") return ["Gemini"];
  if (mode === "Automático") return ["ChatGPT"];
  return team;
}
export const indexAt = (progress: number) => (progress < 30 ? 0 : progress < 75 ? 1 : 2);
export function labelAt(job: Job, index: number) {
  if (job.progress === 100 || index < indexAt(job.progress))
    return ["Planejamento concluído", "Desenvolvimento concluído", "Revisão concluída"][index];
  if (index > indexAt(job.progress))
    return ["Planejamento pendente", "Desenvolvimento pendente", "Revisão pendente"][index];
  return job.paused
    ? `${stages[index]} em pausa`
    : [
        "Planejando a tarefa",
        job.id === "demo" ? "Desenvolvendo componentes" : "Desenvolvendo solução",
        "Revisando e testando",
      ][index];
}
