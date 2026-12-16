import { SessionWatch } from "./session";
import { ChangePassword } from "./password";
import { StudioPage } from "./studio";
import { Maestro } from "./maestro";
import { Connections } from "./connections";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bot,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Circle,
  CircleCheck,
  Clock3,
  Code2,
  Cpu,
  Files,
  FlaskConical,
  Folder,
  FolderKanban,
  GitFork,
  History,
  LayoutGrid,
  Menu,
  Moon,
  Paperclip,
  Pause,
  Play,
  Plus,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Users,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import {
  agent,
  catalog,
  providers,
  modes,
  projectName,
  type Agent,
  type Request,
} from "@arturo/contracts";
import { evaluate, percentage } from "@arturo/policies";
import { Dialog, Toggle } from "@arturo/ui";
import { Logo, Cards, profiles, Mark } from "./agents";
import { SimulationFiles, simulationWarning } from "./simulations";
import {
  projects as initialProjects,
  defaults,
  stages,
  getTeam,
  indexAt,
  labelAt,
  example,
  type Job,
} from "./scenario";
import {
  Account,
  service,
  localRequest,
  LocalError,
  errorText,
  discardDraft,
  type NoteMemory,
} from "./account";
import type { Workspace } from "@arturo/contracts";
import "./style.css";

const studioTitle = service ? "Caderno" : "Estúdio local";
const navigation = [
  ["Visão geral", LayoutGrid],
  [studioTitle, service ? BookOpen : Cpu],
  ["Agentes", Bot],
  ["Maestro", SlidersHorizontal],
  ["Equipes", Users],
  ["Projetos", FolderKanban],
  ["Histórico", History],
  ["Arquivos", Files],
  ["Memória", BrainCircuit],
  ["Automações", Zap],
] as const;
const overview = navigation[0][0];
const appName = "Arturo";
const costLabel = service ? "Sem custos de API" : "Somente assinaturas existentes";
const modeIcons = [Users, Sparkles, Bot, Zap];
function Row({ children, action }: { children: ReactNode; action?: () => void }) {
  return action ? (
    <button type="button" className="row item" onClick={action}>
      {children}
      <ChevronRight />
    </button>
  ) : (
    <div className="row item">{children}</div>
  );
}
function stageAgent(agents: Agent[], index: number) {
  return agents[index] ?? agents[0];
}
function searchText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
function allProjectsLabel(projects: string[]) {
  const base = "Todos os projetos";
  const names = new Set(projects.map((name) => name.replace(/\s+/g, " ")));
  if (!names.has(base)) return base;
  let label = `${base} (sem filtro)`;
  for (let n = 2; names.has(label); n++) label = `${base} (sem filtro ${n})`;
  return label;
}
function TaskHistory({
  jobs,
  projects,
  detail,
}: {
  jobs: Job[];
  projects: string[];
  detail: (job: Job) => void;
}) {
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("");
  const input = useRef<HTMLInputElement>(null);
  if (!jobs.length) return <p>Nenhuma tarefa registrada.</p>;
  const term = searchText(query.trim());
  const matches = jobs.filter(
    (job) =>
      (!project || job.project === project) &&
      (!term || searchText(job.prompt).includes(term) || searchText(job.project).includes(term)),
  );
  return (
    <>
      <search className="historyFilters" aria-label="Filtros do histórico">
        <label>
          Buscar tarefa
          <input
            ref={input}
            type="search"
            autoComplete="off"
            placeholder="Pedido ou projeto"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          Projeto
          <select value={project} onChange={(event) => setProject(event.target.value)}>
            <option value="">{allProjectsLabel(projects)}</option>
            {projects.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <p role="status">
          {matches.length
            ? `${matches.length} ${matches.length === 1 ? "tarefa" : "tarefas"}`
            : "Nenhuma tarefa encontrada."}
        </p>
        <button
          type="button"
          disabled={!query && !project}
          onClick={() => {
            setQuery("");
            setProject("");
            input.current?.focus();
          }}
        >
          Limpar filtros
        </button>
      </search>
      {matches.map((j) => (
        <Row key={j.id} action={() => detail(j)}>
          <Code2 />
          <div>
            <b>{j.prompt}</b>
            <small>
              {j.project} · {j.progress}%
              {j.createdAt &&
                " · " +
                  new Date(j.createdAt).toLocaleString("pt-BR", {
                    timeZone: "America/Manaus",
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
            </small>
          </div>
        </Row>
      ))}
    </>
  );
}
function App({
  local,
  leave,
  draft,
}: {
  local?: Workspace;
  leave?: (message?: string) => void;
  draft?: NoteMemory;
}) {
  const [busy, wait] = useState(false);
  const [failure, report] = useState("");
  const revision = useRef(0);
  const pending = useRef(false);
  const requestId = useRef({ input: "", id: "" });
  const displayName = local?.email ?? local?.username ?? "Demonstração";
  const initials = displayName.slice(0, 2).toUpperCase();
  const username = local?.username;
  const [page, navigate] = useState<string>(() => (draft?.current ? studioTitle : overview));
  const [drawer, show] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!drawer) return;
    const desktop = matchMedia("(min-width: 1041px)");
    const closeDrawer = () => show(false);
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") closeDrawer();
    }
    menu.current?.querySelector<HTMLButtonElement>(".new")?.focus();
    desktop.addEventListener("change", closeDrawer);
    window.addEventListener("keydown", key);
    return () => {
      desktop.removeEventListener("change", closeDrawer);
      window.removeEventListener("keydown", key);
      menuButton.current?.focus();
    };
  }, [drawer]);
  const [dark, theme] = useState(false);
  const [modal, open] = useState("");
  const [mode, pick] = useState<Request["mode"]>(modes[0]);
  const [manual, select] = useState<Agent>("Claude");
  const [plan, assign] = useState<Agent[]>([...providers]);
  const [settings, setSettings] = useState(defaults);
  const [projects, setProjects] = useState(local?.projects ?? initialProjects);
  const [project, setProject] = useState(
    () =>
      draft?.current?.project ??
      local?.jobs[0]?.project ??
      local?.projects[0] ??
      initialProjects[0],
  );
  const [prompt, write] = useState("");
  const [attachment, attach] = useState("");
  const [jobs, update] = useState<Job[]>(local?.jobs ?? [example]);
  const [historyRevision, resetHistory] = useState(0);
  const [lastSelected, choose] = useState<Job>(example);
  const [error, warn] = useState("");
  const [projectError, warnProject] = useState("");
  const [unread, notify] = useState(true);
  const entry = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const job = jobs[0];
  const selected = jobs.find((item) => item.id === lastSelected.id) ?? lastSelected;
  const [maestro, setMaestro] = useState(local?.maestro);
  const team = mode === "Automático" && maestro ? [maestro.provider] : getTeam(mode, plan, manual);
  const Icon = modeIcons[modes.indexOf(mode)];
  const running = !!job && !job.paused && job.progress < 100;
  const logout = async () => {
    try {
      await localRequest("logout", {});
      leave?.();
    } catch (err) {
      report(errorText(err));
    }
  };
  async function save(path: string, body: object) {
    if (pending.current) return false;
    pending.current = true;
    wait(true);
    report("");
    const rev = ++revision.current;
    try {
      const state = await localRequest<Workspace>(path, body, username);
      if (rev !== revision.current) return false;
      setProjects(state.projects);
      setMaestro(state.maestro);
      update(state.jobs);
      return true;
    } catch (e) {
      if (e instanceof LocalError && e.status === 401) leave?.();
      else report(errorText(e));
      return false;
    } finally {
      wait(false);
      pending.current = false;
    }
  }
  useEffect(() => {
    if (!username) return;
    let disposed = false,
      fetching = false;
    async function refresh() {
      if (pending.current || fetching) return;
      const rev = revision.current;
      fetching = true;
      try {
        const state = await localRequest<Workspace>("workspace", undefined, username);
        if (!disposed && revision.current === rev) {
          update(state.jobs);
          setProjects(state.projects);
          setMaestro(state.maestro);
        }
      } catch (err) {
        if (disposed || revision.current !== rev) return;
        if (err instanceof LocalError && err.status === 401) leave?.();
        else report(errorText(err));
      } finally {
        fetching = false;
      }
    }
    const interval = setInterval(refresh, running ? 1000 : 30000);
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [running, username, leave]);
  const close = () => {
    warnProject("");
    open("");
  };
  const go = (name: string) => {
    if (name !== page && !discardDraft(draft)) return false;
    navigate(name);
    show(false);
    close();
    window.scrollTo(0, 0);
    return true;
  };
  function start(projectName = project) {
    if (!go(overview)) return;
    setProject(projectName);
    warn("");
    write("");
    attach("");
    requestAnimationFrame(() => entry.current?.focus());
  }
  function modify(changes: Partial<Job>) {
    update(([first, ...rest]) => [{ ...first, ...changes }, ...rest]);
  }
  useEffect(() => {
    if (!running || username) return;
    const timer = window.setInterval(
      () =>
        update(([first, ...rest]) => [
          { ...first, progress: percentage(first.progress + 4) },
          ...rest,
        ]),
      800,
    );
    return () => window.clearInterval(timer);
  }, [running, username]);
  async function run() {
    if (!prompt.trim()) {
      warn("Escreva uma tarefa antes de executar.");
      entry.current?.focus();
      return;
    }
    if (running) {
      warn("Pause a simulação em andamento antes de iniciar outra.");
      return;
    }
    const result = evaluate({ mode, prompt, route: "simulator", agents: team });
    if (!result.allowed) {
      warn("Revise o pedido e a seleção de agentes.");
      return;
    }
    if (username) {
      const input = { prompt, project, mode, agents: result.plan, attachment, route: "simulator" };
      const key = JSON.stringify(input);
      if (requestId.current.input !== key)
        requestId.current = { input: key, id: crypto.randomUUID() };
      if (!(await save("tasks", { ...input, id: requestId.current.id }))) return;
      requestId.current = { input: "", id: "" };
    } else {
      const next: Job[] = [
        {
          id: String(Date.now()),
          prompt: prompt.trim(),
          attachment,
          project,
          agents: result.plan,
          progress: 0,
          paused: false,
          mode,
        },
        ...jobs,
      ];
      const issue = simulationWarning({ projects, jobs: next });
      if (issue) {
        warn(issue);
        entry.current?.focus();
        return;
      }
      update(next);
    }
    write("");
    warn("");
    attach("");
    notify(true);
  }
  const active = indexAt(job?.progress ?? 0);
  const agentName = agent.extract(["ChatGPT", "Claude", "Gemini"]).safeParse(modal);
  const preferences = Object.entries(settings).map(([label, on]) => (
    <Toggle
      key={label}
      label={label}
      on={on}
      change={() => setSettings({ ...settings, [label]: !on })}
    />
  ));
  function detail(j: Job) {
    choose(j);
    open("Detalhes da tarefa");
  }
  function reuseRequest() {
    const previousTeam = stages.map((_, i) => stageAgent(selected.agents, i));
    const changed =
      prompt !== selected.prompt ||
      project !== selected.project ||
      mode !== selected.mode ||
      (mode === "Manual" && manual !== selected.agents[0]) ||
      (mode === "Equipe de agentes" && previousTeam.some((name, i) => name !== plan[i]));
    if (modal === "Detalhes da tarefa" && (attachment || (prompt && changed))) {
      open("Substituir rascunho?");
      return;
    }
    if (!go(overview)) return;
    setProject(selected.project);
    write(selected.prompt);
    pick(selected.mode);
    if (selected.mode === "Manual") select(selected.agents[0]);
    if (selected.mode === "Equipe de agentes") assign(previousTeam);
    // O anexo é uma referência da tarefa anterior. A nova execução terá outro ID.
    attach("");
    requestId.current = { input: "", id: "" };
    warn("");
    requestAnimationFrame(() => {
      const field = entry.current;
      field?.focus();
      field?.setSelectionRange(field.value.length, field.value.length);
    });
  }
  const flow = (
    <section className="card flow">
      <div className="row">
        <h2>
          <Workflow />
          {service ? "Próxima tarefa" : "Fluxo de trabalho"}
        </h2>
        <button
          type="button"
          aria-label="Editar fluxo"
          className="icon"
          onClick={() => open("Editar fluxo")}
        >
          <SlidersHorizontal />
        </button>
      </div>
      <ol>
        {stages.map((stage, i) => {
          const name = stageAgent(team, i);
          return (
            <li key={stage}>
              <Mark name={name} />
              <div>
                <b>{name}</b>
                <small>{stage}</small>
              </div>
              {i < 2 && <ChevronDown />}
            </li>
          );
        })}
      </ol>
      <div className="toggles">{preferences}</div>
    </section>
  );
  const dashboard = (
    <>
      <Cards open={open} />
      <div className="workspace">
        <div className="left">
          <section className="card composer">
            <div className="row composerHead">
              <h2>
                <Sparkles />O que vamos fazer hoje?
              </h2>
              <button
                type="button"
                className="subtle"
                aria-label="Selecionar projeto"
                title="Selecionar projeto"
                onClick={() => open("Selecionar projeto")}
              >
                <Folder />
                {project}
                <ChevronDown />
              </button>
            </div>
            <textarea
              disabled={busy}
              aria-label="Descrição da tarefa"
              aria-describedby={!username && error ? "task-warning" : undefined}
              ref={entry}
              value={prompt}
              maxLength={4000}
              onChange={(e) => {
                write(e.target.value);
                warn("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) run();
              }}
              placeholder="Descreva a tarefa que deseja realizar..."
            />
            {attachment && (
              <button type="button" className="file" onClick={() => attach("")}>
                {attachment}
                <X size={14} />
              </button>
            )}
            {error && (
              <p
                id="task-warning"
                role="alert"
                className={username ? undefined : "simulationWarning"}
              >
                {error}
              </p>
            )}
            <footer className="row">
              <input
                hidden
                ref={file}
                type="file"
                onChange={(e) => {
                  attach(e.currentTarget.files?.[0]?.name ?? "");
                  e.currentTarget.value = "";
                }}
              />
              <button
                type="button"
                aria-label="Anexar arquivo"
                title="Simular anexo (apenas o nome)"
                className="square"
                onClick={() => file.current?.click()}
              >
                <Paperclip />
              </button>
              <button type="button" className="choice" onClick={() => open("Modo de execução")}>
                <Icon />
                {mode === "Manual" ? manual : mode}
                <ChevronDown size={15} />
              </button>
              <button type="button" className="primary ml-auto" disabled={busy} onClick={run}>
                Executar
                <ArrowUpRight />
              </button>
            </footer>
          </section>
          <section className="card live">
            <div className="row">
              <h2>
                <Activity />
                Atividade ao vivo
              </h2>
              <button type="button" className="link" onClick={() => go("Histórico")}>
                Ver histórico <ChevronRight />
              </button>
            </div>
            {!job ? (
              <p>
                Escolha um projeto e execute a primeira simulação para acompanhar as etapas aqui.
              </p>
            ) : (
              <>
                <div className="row task">
                  <span className="tile">
                    <Code2 />
                  </span>
                  <div className="taskname">
                    <button type="button" onClick={() => detail(job)}>
                      {job.prompt}
                    </button>
                    <small>{job.project}</small>
                  </div>
                  <span className={`badge ${job.progress === 100 ? "done" : ""}`}>
                    <i />
                    {job.progress === 100 ? "Concluída" : job.paused ? "Em pausa" : "Em execução"}
                  </span>
                  {job.progress < 100 && (
                    <button
                      type="button"
                      className="icon"
                      aria-label={running ? "Pausar" : "Continuar"}
                      onClick={() => {
                        if (username)
                          void save(`tasks/${job.id}/${job.paused ? "resume" : "pause"}`, {});
                        else modify({ paused: !job.paused });
                        warn("");
                      }}
                    >
                      {running ? <Pause /> : <Play />}
                    </button>
                  )}
                </div>
                <div className="row meter">
                  <progress value={job.progress} max="100" aria-label="Avanço da tarefa" />
                  <b>{job.progress}%</b>
                </div>
                <ul>
                  {stages.map((s, i) => (
                    <li
                      className={
                        job.progress === 100 || i < active
                          ? "finished"
                          : active === i
                            ? "current"
                            : ""
                      }
                      key={s}
                    >
                      {job.progress === 100 || i < active ? (
                        <CircleCheck />
                      ) : active === i ? (
                        <span className="pulse" />
                      ) : (
                        <Circle />
                      )}
                      {labelAt(job, i)}
                      <span>{stageAgent(job.agents, i)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
        {flow}
      </div>
    </>
  );
  const views: Record<string, ReactNode> = {
    [studioTitle]: (
      <StudioPage
        key={project}
        draft={draft}
        username={username}
        leave={leave}
        project={project}
        projects={projects}
        select={setProject}
      />
    ),
    Maestro: (
      <Maestro
        username={username}
        leave={leave}
        currentTeam={plan}
        apply={setMaestro}
        simulate={
          service
            ? (agents) => {
                assign(agents);
                pick("Equipe de agentes");
                go(overview);
                requestAnimationFrame(() => entry.current?.focus());
              }
            : undefined
        }
      />
    ),
    Agentes: (
      <Connections
        manage={() => go("Maestro")}
        username={username}
        leave={leave}
        select={(name) => {
          pick("Manual");
          select(name);
          go(overview);
        }}
      />
    ),
    Equipes: (
      <section className="card pad">
        <h2>Equipe de agentes</h2>
        {plan.map((a, i) => (
          <Row key={stages[i]} action={() => open("Editar fluxo")}>
            <Mark name={a} />
            <div>
              {a}
              <small>{stages[i]}</small>
            </div>
          </Row>
        ))}
      </section>
    ),
    Histórico: (
      <section className="card pad">
        {!service && (
          <div className="historyActions">
            <button type="button" className="choice" onClick={() => go(studioTitle)}>
              Ver fila do Estúdio local
            </button>
            {!local && (
              <SimulationFiles
                jobs={jobs}
                projects={projects}
                draft={Boolean(prompt || attachment)}
                restore={(copy) => {
                  setProjects(copy.projects);
                  setProject(copy.jobs[0]?.project ?? copy.projects[0]);
                  update(copy.jobs);
                  resetHistory((revision) => revision + 1);
                }}
              />
            )}
          </div>
        )}
        <TaskHistory key={historyRevision} jobs={jobs} projects={projects} detail={detail} />
      </section>
    ),
    Projetos: (
      <section className="card pad">
        <h2>Meus projetos</h2>
        {projects.map((p) => (
          <Row key={p} action={() => start(p)}>
            <Folder />
            {p}
            <small>{jobs.filter((j) => j.project === p).length} tarefa(s)</small>
          </Row>
        ))}
        <button type="button" className="primary" onClick={() => open("Novo projeto")}>
          <Plus />
          Novo projeto
        </button>
      </section>
    ),
    Arquivos: (
      <section className="card pad">
        <h2>Anexos das tarefas</h2>
        <p>A demonstração usa somente o nome do arquivo.</p>
        {jobs.some((j) => j.attachment) ? (
          jobs
            .filter((j) => j.attachment)
            .map((j) => (
              <Row key={j.id}>
                <Files />
                {j.attachment}
                <small>{j.project}</small>
              </Row>
            ))
        ) : (
          <p>Nenhum arquivo anexado.</p>
        )}
      </section>
    ),
    Memória: (
      <section className="card pad">
        <h2>Memória do projeto</h2>
        <Row action={() => go(studioTitle)}>
          <BookOpen />
          Abrir Caderno do Maestro
        </Row>
        <p>
          {project} ·{" "}
          {settings["Memória compartilhada"]
            ? "Compartilhamento simulado"
            : "Compartilhamento desativado"}
        </p>
        {jobs
          .filter((j) => j.project === project)
          .map((j) => (
            <Row key={j.id}>
              <BrainCircuit />
              <div>
                {j.prompt}
                <small>
                  {labelAt(j, indexAt(j.progress))} · {j.progress}%
                </small>
              </div>
            </Row>
          ))}
        <button type="button" className="choice" onClick={() => open("Selecionar projeto")}>
          Trocar projeto
        </button>
      </section>
    ),
    Automações: (
      <section className="card pad">
        {!service && (
          <Row action={() => go(studioTitle)}>
            <Cpu />
            Agendar no Estúdio local
          </Row>
        )}
        <h2>Regras da simulação</h2>
        <p>Preferências ilustrativas. Nenhuma ação externa será executada.</p>
        {preferences}
      </section>
    ),
    Configurações: (
      <section className="card pad">
        <h2>Preferências</h2>
        <Toggle label="Tema escuro" on={dark} change={() => theme(!dark)} />
        <Row action={() => open("Controle de custos")}>
          <ShieldCheck />
          {costLabel}
        </Row>
        <Row action={() => open("Demonstração")}>
          <FlaskConical />
          Sobre esta demonstração
        </Row>
      </section>
    ),
    "Minha conta": (
      <section className="card pad">
        <h2>
          {service
            ? "Conta no servidor"
            : username
              ? "Minha conta local"
              : "Perfil de demonstração"}
        </h2>
        <Row>
          <span className="avatar">{initials}</span>
          <div>
            {displayName}
            <small>Espaço pessoal</small>
          </div>
        </Row>
        {username ? (
          <>
            <p>
              Projetos e histórico ficam {service ? "no servidor do Arturo" : "neste computador"}.
              As tarefas usam apenas o simulador.
            </p>
            {service && leave && <ChangePassword username={username} expired={leave} />}
            <button type="button" className="choice" onClick={logout}>
              Sair da conta
            </button>
          </>
        ) : (
          <p>Não há sessão real ou credenciais neste protótipo.</p>
        )}
      </section>
    ),
  };
  return (
    <div className={dark ? "app dark" : "app"}>
      {service && username && leave && <SessionWatch username={username} leave={leave} />}
      {drawer && (
        <button
          type="button"
          className="overlay"
          aria-label="Fechar menu"
          onClick={() => show(false)}
        />
      )}
      <aside ref={menu} id="main-menu" className={drawer ? "visible" : ""}>
        <Logo />
        <button type="button" className="primary new" onClick={() => start()}>
          <Plus />
          Nova tarefa
        </button>
        <nav>
          {navigation.map(([title, Glyph], i) => (
            <div key={title}>
              {i === 0 && <h4>Principal</h4>}
              {i === 6 && <h4>Espaço de trabalho</h4>}
              <button
                type="button"
                aria-current={page === title ? "page" : undefined}
                className={page === title ? "active" : ""}
                onClick={() => go(title)}
              >
                <Glyph />
                {title}
              </button>
            </div>
          ))}
        </nav>
        <div className="lower">
          <button type="button" onClick={() => go("Configurações")}>
            <Settings2 />
            Configurações
          </button>
          <button
            type="button"
            aria-label="Minha conta"
            className="user"
            onClick={() => go("Minha conta")}
          >
            <span className="avatar">{initials}</span>
            <div>
              {displayName}
              <small>Minha conta</small>
            </div>
            <ChevronsUpDown className="ml-auto" />
          </button>
        </div>
      </aside>
      <main inert={drawer}>
        <header className="top row">
          <button
            type="button"
            ref={menuButton}
            aria-controls="main-menu"
            aria-expanded={drawer}
            className="hamb icon"
            aria-label="Abrir menu"
            onClick={() => show(true)}
          >
            <Menu />
          </button>
          <h1>{page === "Maestro" ? "Configuração do Maestro" : page}</h1>
          {page !== studioTitle && (
            <button
              type="button"
              className={page === "Maestro" ? "demo maestroDemo" : "demo"}
              onClick={() => open("Demonstração")}
            >
              <FlaskConical />
              {username ? "IA simulada" : "Demonstração"}
            </button>
          )}
          <button type="button" className="safe ml-auto" onClick={() => open("Controle de custos")}>
            <ShieldCheck />
            {costLabel}
          </button>
          <div className="tools">
            <button
              type="button"
              className="icon"
              aria-label="Alternar tema"
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Notificações"
              onClick={() => {
                open("Notificações");
                notify(false);
              }}
            >
              <Bell />
              {unread && <i />}
            </button>
          </div>
        </header>
        <div className="content">
          {failure && !modal && (
            <div className="sessionError" role="alert">
              {failure}
            </div>
          )}
          {page === overview ? dashboard : views[page]}
        </div>
      </main>
      {modal && (
        <Dialog
          key={modal === "Substituir rascunho?" ? "draft" : "panel"}
          title={modal}
          close={close}
        >
          {failure && <div role="alert">{failure}</div>}
          {agentName.success && (
            <>
              <Row>
                <Mark name={agentName.data} />
                <div>
                  {profiles[agentName.data].vendor}
                  <small>{profiles[agentName.data].role}</small>
                </div>
              </Row>
              <p>Cota simulada de {profiles[agentName.data].amount}%. Nenhuma conexão real.</p>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  pick("Manual");
                  select(agentName.data);
                  go(overview);
                }}
              >
                Usar na simulação
              </button>
            </>
          )}
          {modal === "Selecionar projeto" && (
            <>
              {projects.map((p) => (
                <Row
                  key={p}
                  action={() => {
                    setProject(p);
                    close();
                  }}
                >
                  <Folder />
                  {p}
                  {project === p && <Check />}
                </Row>
              ))}
              <button type="button" className="primary" onClick={() => open("Novo projeto")}>
                Novo projeto
              </button>
            </>
          )}
          {modal === "Novo projeto" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const field = e.currentTarget.elements.namedItem("name");
                if (!(field instanceof HTMLInputElement)) return;
                const name = field.value.trim();
                if (!name) return;
                if (username) {
                  if (!(await save("projects", { name }))) return;
                } else {
                  const next = [...new Set([...projects, name])];
                  const issue = projectName.safeParse(name).success
                    ? simulationWarning({ projects: next, jobs })
                    : "Revise o nome do projeto. Remova tabulações e caracteres de controle.";
                  if (issue) {
                    warnProject(issue);
                    field.focus();
                    return;
                  }
                  setProjects(next);
                }
                setProject(name);
                close();
              }}
            >
              <label>
                Nome do projeto
                <input
                  name="name"
                  required
                  maxLength={48}
                  pattern=".*\S.*"
                  aria-invalid={projectError ? true : undefined}
                  aria-describedby={projectError ? "project-warning" : undefined}
                  onChange={() => warnProject("")}
                />
              </label>
              {projectError && (
                <p id="project-warning" role="alert" className="simulationWarning">
                  {projectError}
                </p>
              )}
              <button type="submit" className="primary">
                Criar projeto
              </button>
            </form>
          )}
          {modal === "Modo de execução" &&
            modes.map((m, i) => {
              const Glyph = modeIcons[i];
              return (
                <Row
                  key={m}
                  action={() => {
                    pick(m);
                    open(m === "Manual" ? "Escolher agente" : "");
                  }}
                >
                  <Glyph />
                  <div>
                    {m}
                    <small>
                      {
                        [
                          "Distribui o trabalho por etapa",
                          maestro ? `Maestro · ${maestro.provider}` : "Simula seleção do ChatGPT",
                          "Escolha um único agente",
                          "Prioriza a maior cota ilustrativa",
                        ][i]
                      }
                    </small>
                  </div>
                </Row>
              );
            })}
          {modal === "Escolher agente" &&
            catalog.map((a) => (
              <Row
                key={a}
                action={() => {
                  select(a);
                  close();
                }}
              >
                <Mark name={a} />
                {a}
              </Row>
            ))}
          {modal === "Editar fluxo" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                assign(stages.map((s) => agent.parse(data.get(s))));
                pick(modes[0]);
                close();
              }}
            >
              {stages.map((s, i) => (
                <label key={s}>
                  {s}
                  <select aria-label={s} name={s} defaultValue={plan[i]}>
                    {catalog.map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
              ))}
              <button type="submit" className="primary">
                Salvar equipe
              </button>
            </form>
          )}
          {modal === "Notificações" && !job && <p>Sem novidades.</p>}
          {modal === "Notificações" && job && (
            <Row action={() => detail(job)}>
              <Bell />
              <div>
                {job.prompt}
                <small>Simulação · {job.progress}%</small>
              </div>
            </Row>
          )}
          {modal === "Substituir rascunho?" && (
            <>
              <p>
                O rascunho será substituído pelo pedido escolhido, com seu projeto e modo de execução.
                {attachment && " O anexo atual será removido."}
              </p>
              <div className="requestActions">
                <button type="button" className="primary" disabled={busy} onClick={reuseRequest}>
                  Substituir rascunho
                </button>
                <button type="button" className="choice" onClick={() => detail(selected)}>
                  Cancelar
                </button>
              </div>
            </>
          )}
          {modal === "Detalhes da tarefa" && (
            <>
              <p>{selected.prompt}</p>
              <Row>
                <Folder />
                {selected.project}
              </Row>
              <Row>
                <GitFork />
                {selected.agents.join(" → ")}
              </Row>
              <Row>
                <Clock3 />
                {selected.progress}% · {selected.mode}
              </Row>
              {selected.orchestration && (
                <p>
                  {selected.orchestration.profile} · {selected.orchestration.models.join(" → ")}
                </p>
              )}
              {selected.attachment && <p>Ao reutilizar, escolha o anexo novamente.</p>}
              {selected.mode === "Automático" && maestro && (
                <p>O novo pedido usará a configuração atual do Maestro.</p>
              )}
              <div className="requestActions">
                {selected.progress < 100 && (
                  <button
                    type="button"
                    className="primary"
                    disabled={running && selected.id !== job.id}
                    onClick={async () => {
                      if (username) {
                        if (!(await save(`tasks/${selected.id}/resume`, {}))) return;
                      } else
                        update([
                          { ...selected, paused: false },
                          ...jobs.filter((j) => j.id !== selected.id),
                        ]);
                      setProject(selected.project);
                      go(overview);
                    }}
                  >
                    Continuar simulação
                  </button>
                )}
                <button
                  type="button"
                  className={selected.progress < 100 ? "choice" : "primary"}
                  disabled={busy}
                  onClick={reuseRequest}
                >
                  Reutilizar pedido
                </button>
              </div>
            </>
          )}
          {modal === "Controle de custos" && (
            <>
              <Row>
                <ShieldCheck />
                {costLabel}
              </Row>
              <p>
                Limite adicional de R$ 0,00. APIs externas, compras e recargas estão bloqueadas.
              </p>
            </>
          )}
          {modal === "Demonstração" && (
            <p>
              {appName} simula agentes, cotas, andamento e regras.{" "}
              {username
                ? service
                  ? "Seus projetos e tarefas ficam salvos no servidor."
                  : "Seus projetos e tarefas ficam salvos neste computador."
                : "As tarefas ficam apenas nesta aba e são descartadas ao recarregar."}{" "}
              Nenhum pedido é enviado a um fornecedor.
            </p>
          )}
        </Dialog>
      )}
    </div>
  );
}
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    service || document.documentElement.dataset.arturo === "local" ? (
      <Account>
        {(data, leave, draft) => (
          <App key={data.username} local={data} leave={leave} draft={draft} />
        )}
      </Account>
    ) : (
      <App />
    ),
  );
