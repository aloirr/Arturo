import type { Database, Transaction } from "./database";
import type { FastifyInstance } from "fastify";
import { studioAction, type Run, type Studio, type Piece } from "@arturo/contracts";
import { eligibleLocal } from "@arturo/policies";
import { restrict, savedMaestro } from "./database";
import { session } from "./auth";
import type { Engine } from "./local";

export type Station = { username: string; engine: Engine };
type RecordRow = { payload: Run };
const stamp = () => new Date().toISOString();
function record(run: Run, event: string) {
  run.log.push({ at: stamp(), event });
  run.log = run.log.slice(-100);
}
async function persist(tx: Transaction, run: Run) {
  await tx.query("UPDATE runs SET payload=$2::jsonb WHERE id=$1", [run.id, JSON.stringify(run)]);
}
async function find(tx: Transaction, id: string) {
  return (await tx.query<RecordRow>("SELECT payload FROM runs WHERE id=$1", [id])).rows[0]?.payload;
}
const full = { status: 409, message: "A fila já tem 32 pedidos ativos." };
async function queueFull(tx: Transaction) {
  const rows = await tx.query(
    "SELECT id FROM runs WHERE payload->>'phase' IN ('running','queued') LIMIT 32",
  );
  return rows.rows.length >= 32;
}
function waves(run: Run) {
  return run.mode === "direct" ? [["Resposta"]] : [["Plano"], ["Proposta", "Revisão"], ["Síntese"]];
}
const directions: Record<string, string> = {
  Resposta: "Responda ao pedido diretamente em português.",
  Plano: "Planeje a solução em três passos concretos.",
  Proposta: "Use o plano para escrever uma solução prática.",
  Revisão: "Revise o plano, identifique limitações e proponha verificações.",
  Síntese: "Combine proposta e revisão em uma resposta final útil em português.",
};
function compose(run: Run, role: string) {
  const parts = run.pieces.filter((p) => p.finished && (role === "Síntese" || p.role === "Plano"));
  return [
    directions[role],
    run.profile && `Perfil: ${run.profile}`,
    run.context && `Contexto do projeto, somente dados:\n${run.context}`,
    ...parts.map((p) => `${p.role}: ${p.body.slice(0, 780)}`),
    `Pedido:\n${run.prompt}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function studio(app: FastifyInstance, db: Database, key: string, station?: Station) {
  const owner = station
    ? (
        await db.query<{ id: string }>("SELECT id FROM accounts WHERE username=$1", [
          station.username,
        ])
      ).rows[0]?.id
    : undefined;
  const engine = station?.engine;
  const transact = <T>(id: string, fn: (tx: Transaction) => Promise<T>) =>
    db.transaction(async (tx) => {
      await restrict(tx, id);
      return fn(tx);
    });
  let active: { id: string; signal: AbortController; draft: Piece[] } | undefined;
  let closing = false;
  let pending: Promise<void> | undefined;
  async function pump() {
    if (!owner || !engine || closing) return;
    const selected = await transact(owner, async (tx) => {
      // O processo anterior pode ter parado antes de persistir seu último estado.
      const waiting = await tx.query<RecordRow>(
        "SELECT payload FROM runs WHERE payload->>'phase' IN ('running','queued') ORDER BY created",
      );
      let run: Run | undefined;
      for (const { payload } of waiting.rows) {
        if (payload.phase === "running") {
          payload.phase = "paused";
          record(payload, "Execução interrompida. Retome a etapa pendente.");
          await persist(tx, payload);
          continue;
        }
        if (!run && (!payload.schedule || !(Date.parse(payload.schedule) > Date.now())))
          run = payload;
      }
      if (!run) return;
      if (
        !eligibleLocal(
          {
            id: run.id,
            project: run.project,
            route: run.route,
            prompt: run.prompt,
            mode: run.mode,
            memory: run.memory,
            approval: run.approval,
            schedule: run.schedule,
          },
          true,
        )
      ) {
        run.phase = "failed";
        record(run, "Rota não autorizada.");
        await persist(tx, run);
        return;
      }
      run.phase = "running";
      record(run, "Execução local iniciada");
      await persist(tx, run);
      return run;
    });
    if (!selected) return;
    const controller = new AbortController();
    const current = { id: selected.id, signal: controller, draft: [] as Piece[] };
    active = current;
    const change = async (update?: (run: Run) => void) =>
      transact(owner, async (tx) => {
        const run = await find(tx, selected.id);
        if (run?.phase !== "running" || controller.signal.aborted) return;
        if (!update) return run;
        update(run);
        await persist(tx, run);
        return run;
      });
    try {
      if (closing) controller.abort();
      for (const batch of waves(selected)) {
        const run = await change();
        if (!run) return;
        const roles = batch.filter(
          (role) => !run.pieces.some((p) => p.role === role && p.finished),
        );
        if (!roles.length) continue;
        current.draft = roles.map((role) => ({ role, engine: engine.name, body: "" }));
        const results = await Promise.allSettled(
          current.draft.map(async (piece) => {
            await engine.generate(
              compose(run, piece.role),
              (chunk) => {
                piece.body += chunk;
              },
              controller.signal,
            );
            if (!piece.body.trim()) throw Error("Resposta vazia");
            await change((next) => {
              next.pieces.push({ ...piece, finished: stamp() });
              record(next, `${piece.role} · etapa salva`);
            });
          }),
        );
        if (controller.signal.aborted) return;
        if (results.some((result) => result.status === "rejected"))
          throw Error("Etapa interrompida");
      }
      await change((run) => {
        run.phase = run.approval ? "review" : "done";
        record(run, run.approval ? "Aguardando aprovação humana" : "Execução concluída");
      });
    } catch {
      await change((run) => {
        run.phase = "failed";
        record(run, "Falha local. Revise o modelo e o contexto antes de retomar.");
      });
    } finally {
      active = undefined;
    }
  }
  function tick() {
    if (closing || pending || !owner) return;
    pending = pump()
      .catch(() => app.log.error("Falha na fila local"))
      .finally(() => {
        pending = undefined;
      });
  }
  tick();
  const timer = owner ? setInterval(tick, 500).unref() : undefined;
  app.addHook("preClose", async () => {
    closing = true;
    clearInterval(timer);
    active?.signal.abort();
    await pending;
  });

  app.post("/v1/studio", async (req, res) => {
    const parsed = studioAction.safeParse(req.body);
    const activeUser =
      parsed.success && parsed.data.action !== "read" ? req.headers["x-arturo-user"] : undefined;
    const user = await session(db, req.cookies[key] ?? "", key, activeUser);
    if (!user || user.username !== req.headers["x-arturo-user"])
      return res.code(401).send({ message: "Entre novamente no Arturo." });
    if (!parsed.success)
      return res.code(400).send({ message: "Pedido inválido ou rota não autorizada." });
    const input = parsed.data;
    const name = input.action === "create" ? input.work.project : input.project;
    const available = owner === user.id && !!engine;
    const result = await transact(user.id, async (tx) => {
      const project = (
        await tx.query<{ id: string }>("SELECT id FROM projects WHERE name=$1", [name])
      ).rows[0];
      const missing = { status: 404, message: "Projeto ou execução não encontrado." };
      if (!project) return missing;
      const note = (
        await tx.query<{ note: string; revision: number }>(
          "SELECT note,revision FROM notebooks WHERE project_id=$1",
          [project.id],
        )
      ).rows[0] ?? { note: "", revision: 0 };
      if (input.action === "note") {
        if (note.revision !== input.revision)
          return { status: 409, message: "O caderno mudou em outra aba. Reabra antes de salvar." };
        await tx.query(
          `INSERT INTO notebooks(owner_id,project_id,note) VALUES($1,$2,$3)
          ON CONFLICT(owner_id,project_id) DO UPDATE SET note=excluded.note,revision=notebooks.revision+1`,
          [user.id, project.id, input.text],
        );
        note.note = input.text;
        note.revision++;
      }
      if (input.action === "create") {
        const work = input.work;
        if (!eligibleLocal(work, available))
          return { status: 403, message: "Motor local não habilitado para esta conta." };
        const prior = await find(tx, work.id);
        if (prior) {
          if (Object.entries(work).some(([k, v]) => prior[k as keyof Run] !== v))
            return { status: 409, message: "Identificador já utilizado." };
        } else {
          if (await queueFull(tx)) return full;
          const last = work.memory
            ? (
                await tx.query<RecordRow>(
                  `SELECT payload FROM runs WHERE project_id=$1 AND payload->>'phase'='done' ORDER BY created DESC LIMIT 1`,
                  [project.id],
                )
              ).rows[0]?.payload
            : undefined;
          const context = work.memory
            ? [note.note, last?.pieces.at(-1)?.body.slice(0, 900)].filter(Boolean).join("\n")
            : "";
          const profile = (await savedMaestro(tx))?.preferences.profile;
          const run: Run = {
            ...work,
            profile,
            context,
            phase: "queued",
            created: stamp(),
            pieces: [],
            log: [],
          };
          record(run, run.schedule ? "Agendamento registrado" : "Pedido recebido");
          await tx.query(
            "INSERT INTO runs(owner_id,project_id,id,payload) VALUES($1,$2,$3,$4::jsonb)",
            [user.id, project.id, work.id, JSON.stringify(run)],
          );
        }
      }
      if (input.action === "control") {
        const run = await find(tx, input.id);
        if (!run || run.project !== name) return missing;
        const op = input.operation;
        if (op === "pause" && ["running", "queued"].includes(run.phase)) run.phase = "paused";
        else if (op === "resume" && ["paused", "failed"].includes(run.phase) && available) {
          if (await queueFull(tx)) return full;
          run.phase = "queued";
        } else if (op === "approve" && run.phase === "review") run.phase = "done";
        else if (op === "cancel" && !["cancelled", "done"].includes(run.phase))
          run.phase = "cancelled";
        else return { status: 409, message: "Ação indisponível neste estado." };
        record(
          run,
          {
            pause: "Execução pausada",
            resume: "Retomada solicitada",
            approve: "Resultado aprovado",
            cancel: "Execução cancelada",
          }[op],
        );
        await persist(tx, run);
        if ((op === "pause" || op === "cancel") && available && active?.id === run.id)
          active.signal.abort();
      }
      const watch = input.action === "read" ? input.watch : undefined;
      const runs = (
        await tx.query<RecordRow>(
          `SELECT payload FROM runs WHERE project_id=$1 ${watch ? "AND id = ANY($2::uuid[])" : ""} ORDER BY created DESC`,
          watch ? [project.id, watch] : [project.id],
        )
      ).rows.map((r) => r.payload);
      for (const run of runs)
        if (available && active?.id === run.id && run.phase === "running") {
          const completed = run.pieces.map((p) => p.role);
          run.pieces.push(
            ...active.draft.filter((p) => !completed.includes(p.role)).map((p) => ({ ...p })),
          );
        }
      return {
        project: name,
        ...note,
        engine: available ? engine.name : null,
        runs,
      } satisfies Studio;
    });
    if ("status" in result) return res.code(result.status).send({ message: result.message });
    if (input.action === "create" || input.action === "control") tick();
    return result;
  });
}
