import { useState, useRef, useEffect } from "react";
import {
  BookOpen,
  Check,
  Clock3,
  Cpu,
  Download,
  History,
  Pause,
  Play,
  Send,
  ShieldCheck,
  Square,
  Workflow,
} from "lucide-react";
import type { Studio, Run, Phase, StudioAction } from "@arturo/contracts";
import {
  service,
  localRequest,
  LocalError,
  errorText,
  discardDraft,
  type NoteMemory,
} from "./account";

const captions: Record<Phase, string> = {
  queued: "Na fila",
  running: "Em execução",
  paused: "Em pausa",
  failed: "Falha",
  review: "Aprovação pendente",
  done: "Concluída",
  cancelled: "Cancelada",
};
const date = (value: string) =>
  new Date(value).toLocaleString("pt-BR", {
    timeZone: "America/Manaus",
    dateStyle: "short",
    timeStyle: "short",
  });
function download(run: Run) {
  const text = [
    `Arturo · ${run.project}`,
    run.created,
    captions[run.phase],
    run.profile,
    "Pedido",
    run.prompt,
    "Memória usada",
    run.context || "Sem contexto anterior",
    ...run.pieces.flatMap((p) => [`${p.role} · ${p.engine} · ${p.finished ?? "parcial"}`, p.body]),
    "Registro UTC",
    ...run.log.map((e) => `${e.at} · ${e.event}`),
  ]
    .filter(Boolean)
    .join("\n\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `arturo-${run.id}.txt`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function StudioPage({
  project,
  projects,
  select,
  username,
  leave,
  draft,
}: {
  draft?: NoteMemory;
  project: string;
  projects: string[];
  select: (project: string) => void;
  username?: string;
  leave?: () => void;
}) {
  const [data, set] = useState<Studio>();
  const [selected, choose] = useState("");
  const [note, write] = useState("");
  const [revision, version] = useState(0);
  const [prompt, edit] = useState("");
  const [schedule, when] = useState("");
  const [team, group] = useState(false);
  const [memory, remember] = useState(true);
  const [approval, gate] = useState(true);
  const [pending, wait] = useState<StudioAction["action"] | null>(null);
  const busy = pending !== null;
  const [error, warn] = useState("");
  const [notice, tell] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const serial = useRef(0);
  const key = useRef({ value: "", id: "" });
  const watch = !service && data?.runs.some((r) => r.phase === "running" || r.phase === "queued");
  async function submit(action: StudioAction, reloadNote = false) {
    if (!username || busy) return;
    const ticket = ++serial.current;
    if (reloadNote || action.action !== "read") {
      wait(action.action);
      tell("");
    }
    try {
      const result = await localRequest<Studio>("studio", action, username);
      if (ticket !== serial.current) return;
      const saved = draft?.current;
      warn("");
      if (
        !data &&
        !reloadNote &&
        saved &&
        saved.username === username &&
        saved.project === project &&
        saved.text !== result.note
      ) {
        write(saved.text);
        version(saved.revision);
        if (saved.revision === result.revision)
          tell("Rascunho recuperado. Salve para confirmar a edição.");
        else warn("O caderno mudou. Copie o rascunho recuperado antes de atualizar.");
      } else if (reloadNote || !data || action.action === "note") {
        write(result.note);
        version(result.revision);
        if (action.action === "note") tell("Caderno salvo.");
      }
      if (action.action === "create") {
        choose(action.work.id);
        edit("");
        when("");
        key.current = { value: "", id: "" };
      }
      if (action.action === "read" && action.watch && data) {
        const byId = new Map(result.runs.map((r) => [r.id, r]));
        result.runs = data.runs.map((r) => byId.get(r.id) ?? r);
      }
      set(result);
    } catch (e) {
      if (ticket === serial.current) {
        if (e instanceof LocalError && e.status === 401) leave?.();
        else warn(errorText(e));
      }
    } finally {
      if (ticket === serial.current) wait(null);
    }
  }
  useEffect(() => {
    if (!username || busy) return;
    if (!data) {
      void submit({ action: "read", project });
      return;
    }
    if (!watch) return;
    const timer = setTimeout(
      () =>
        void submit({
          action: "read",
          project,
          watch: data.runs
            .filter((r) => r.phase === "running" || r.phase === "queued")
            .slice(0, 32)
            .map((r) => r.id),
        }),
      data.runs.some((r) => r.phase === "running") ? 650 : 2300,
    );
    return () => clearTimeout(timer);
  }, [username, project, data, busy, watch]);
  const current = data?.runs.find((r) => r.id === selected) ?? data?.runs[0];
  const control = (operation: "approve" | "cancel" | "pause" | "resume") =>
    current && submit({ action: "control", project, id: current.id, operation });
  const dirty = !!data && note !== data.note;
  useEffect(() => {
    if (draft && username && data)
      draft.current = dirty ? { username, project, revision, text: note } : null;
  }, [draft, username, data, dirty, project, revision, note]);
  function start() {
    if (!data?.engine || busy || !prompt.trim()) return;
    const at = schedule ? new Date(schedule) : null;
    if (at && (!Number.isFinite(at.getTime()) || at.getTime() <= Date.now()))
      return warn("Escolha um horário futuro.");
    const input = {
      project,
      prompt,
      mode: team ? ("team" as const) : ("direct" as const),
      route: "offline" as const,
      memory,
      approval,
      schedule: at?.toISOString() ?? null,
    };
    const value = JSON.stringify(input);
    if (key.current.value !== value) key.current = { value, id: crypto.randomUUID() };
    void submit({ action: "create", work: { id: key.current.id, ...input } });
  }
  const projectSelect = (
    <select
      aria-label={service ? "Projeto do caderno" : "Projeto do Estúdio"}
      value={project}
      disabled={busy}
      onChange={(e) => {
        if (discardDraft(draft, !!(prompt || schedule))) select(e.target.value);
      }}
    >
      {projects.map((p) => (
        <option key={p}>{p}</option>
      ))}
    </select>
  );
  const failure = error && (
    <div role="alert">
      {error}{" "}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (!draft?.current || confirm("Descartar a edição e carregar o caderno salvo?"))
            void submit({ action: "read", project }, true);
        }}
      >
        {pending === "read" ? "Atualizando…" : "Atualizar"}
      </button>
    </div>
  );
  const notebook = (
    <section className="card">
      <div className="row">
        <h2>
          <BookOpen />
          Caderno do Maestro
        </h2>
        {service && projectSelect}
      </div>
      <p>
        {service ? (
          "Guarde objetivos, requisitos e decisões deste projeto no servidor."
        ) : (
          <>
            Guarde objetivos, requisitos e decisões de <b>{project}</b>. A memória inclui o caderno
            salvo e o início da última resposta concluída.
          </>
        )}
      </p>
      <textarea
        aria-label="Caderno do Maestro"
        value={note}
        onChange={(e) => {
          write(e.target.value);
          tell("");
        }}
        disabled={!data || busy}
        maxLength={2000}
        placeholder="Registre decisões para as próximas tarefas…"
      />
      <div className="noteActions">
        <button
          type="button"
          className="saveNote"
          disabled={busy || !dirty}
          onClick={() => submit({ action: "note", project, text: note, revision })}
        >
          {pending === "note" ? "Salvando…" : "Salvar caderno"}
        </button>
        {notice && <p role="status">{notice}</p>}
        {service && <small>{note.length} / 2000</small>}
      </div>
      {service && failure}
    </section>
  );
  if (service) return <div className="studio notebook">{notebook}</div>;
  return (
    <div className="studio">
      <div className="studioColumn">
        <section className="card">
          <div className="row">
            <h2>
              <Cpu />
              Execução local
            </h2>
            {projectSelect}
          </div>
          <p className="engineState">
            <ShieldCheck />
            {data?.engine
              ? `${data.engine} · CPU · Sem API externa`
              : username
                ? "Motor local não habilitado"
                : "Prévia offline · entre no Arturo local"}
          </p>
          {username && data && !data.engine && (
            <details>
              <summary>Como habilitar o modelo</summary>
              <p>
                Na instalação pessoal Linux, rode <code>pnpm preparar:local</code> uma vez. Reinicie
                com <code>ARTURO_LOCAL_USER={username} pnpm local</code>. O preparo baixa o modelo e
                as dependências.
              </p>
            </details>
          )}
          <div className="method">
            <button type="button" aria-pressed={!team} onClick={() => group(false)}>
              <Send />
              Resposta direta
            </button>
            <button type="button" aria-pressed={team} onClick={() => group(true)}>
              <Workflow />
              Equipe local
            </button>
          </div>
          {team && (
            <p>
              O mesmo modelo cria o plano, gera proposta e revisão em paralelo e prepara a síntese.
            </p>
          )}
          <textarea
            aria-label="Pedido local"
            value={prompt}
            disabled={busy}
            maxLength={1600}
            onChange={(e) => edit(e.target.value)}
            placeholder="O que o modelo deve fazer neste projeto?"
          />
          <div className="flags">
            <label>
              <input
                type="checkbox"
                checked={memory}
                onChange={(e) => remember(e.target.checked)}
              />
              Usar memória do projeto
            </label>
            <label>
              <input type="checkbox" checked={approval} onChange={(e) => gate(e.target.checked)} />
              Exigir aprovação final
            </label>
          </div>
          <div className="row launch">
            <label>
              <Clock3 />
              Agendar · hora do dispositivo
              <input
                type="datetime-local"
                aria-label="Agendar no horário do dispositivo"
                value={schedule}
                onChange={(e) => when(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="primary"
              onClick={start}
              disabled={busy || !data?.engine || !prompt.trim() || (memory && dirty)}
            >
              <Play />
              {schedule ? "Agendar tarefa" : "Executar localmente"}
            </button>
          </div>
          {schedule && (
            <p>Horário do dispositivo. O servidor precisa estar ligado para executar no horário.</p>
          )}
          {memory && dirty && <p>Salve as mudanças no Caderno antes de executar.</p>}
          {failure}
        </section>
        <section className="card result">
          <div className="row">
            <h2 tabIndex={-1} ref={title}>
              <Workflow />
              Resultado e etapas
            </h2>
            {current && (
              <span className="phase" aria-live="polite">
                {captions[current.phase]}
              </span>
            )}
          </div>
          {!current ? (
            <p>A resposta aparecerá aqui durante a execução.</p>
          ) : (
            <>
              <p className="requestText">{current.prompt}</p>
              {current.schedule && <p>Agendada para {date(current.schedule)} · Manaus</p>}
              {current.pieces.map((p) => (
                <article key={p.role}>
                  <h3>
                    {p.role}
                    <small>{p.finished ? "Etapa salva" : "Gerando…"}</small>
                  </h3>
                  <div>{p.body}</div>
                </article>
              ))}
              <div className="runActions">
                {["running", "queued"].includes(current.phase) && (
                  <button disabled={busy} type="button" onClick={() => control("pause")}>
                    <Pause />
                    Pausar
                  </button>
                )}
                {["failed", "paused"].includes(current.phase) && (
                  <button
                    type="button"
                    disabled={busy || !data?.engine}
                    onClick={() => control("resume")}
                  >
                    <Play />
                    Retomar
                  </button>
                )}
                {current.phase === "review" && (
                  <button type="button" disabled={busy} onClick={() => control("approve")}>
                    <Check />
                    Aprovar resultado
                  </button>
                )}
                {!["done", "cancelled"].includes(current.phase) && (
                  <button type="button" disabled={busy} onClick={() => control("cancel")}>
                    <Square />
                    Cancelar
                  </button>
                )}
                <button type="button" onClick={() => download(current)}>
                  <Download />
                  Exportar contexto
                </button>
              </div>
              {current.phase === "failed" && <p role="alert">{current.log.at(-1)?.event}</p>}
              <details>
                <summary>Memória e registro de execução</summary>
                <p>{current.context || "Nenhum contexto anterior."}</p>
                {current.log.map((event, i) => (
                  <div key={`${event.at}-${i}`}>
                    {date(event.at)} · {event.event}
                  </div>
                ))}
              </details>
            </>
          )}
        </section>
      </div>
      <div className="studioColumn">
        {notebook}
        <section className="card">
          <h2>
            <History />
            Fila e histórico
          </h2>
          {!data?.runs.length && <p>Sem execuções locais neste projeto.</p>}
          {data?.runs.map((run) => (
            <button
              type="button"
              className="runRow"
              aria-pressed={run.id === current?.id}
              key={run.id}
              onClick={() => {
                choose(run.id);
                requestAnimationFrame(() => {
                  title.current?.focus();
                  title.current?.scrollIntoView({ block: "center" });
                });
              }}
            >
              <b>{run.prompt}</b>
              <span>
                {captions[run.phase]} · {date(run.created)}
              </span>
            </button>
          ))}
        </section>
      </div>
    </div>
  );
}
