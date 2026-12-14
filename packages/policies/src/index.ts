import { request, localWork } from "@arturo/contracts";
// RN-CUSTO-001 e RN-CUSTO-008. Nenhum caminho real nesta versão.
export function evaluate(input: unknown) {
  const parsed = request.safeParse(input);
  if (!parsed.success) return { allowed: false, reason: "invalid" } as const;
  const { route, mode, agents } = parsed.data;
  if (route !== "simulator") return { allowed: false, reason: "external_blocked" } as const;
  if (mode === "Manual" && agents.length !== 1)
    return { allowed: false, reason: "invalid" } as const;
  return { allowed: true, simulator: true, extraCostCents: 0, plan: agents } as const;
}
export function percentage(value: number) {
  if (!Number.isFinite(value)) throw new Error("Progresso inválido");
  return Math.min(100, Math.max(0, Math.round(value)));
}

// A rota offline aceita somente o contrato fechado de geração local de texto.
export function eligibleLocal(input: unknown, installed: boolean) {
  return installed && localWork.safeParse(input).success;
}
