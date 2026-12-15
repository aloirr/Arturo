import { useEffect, useState } from "react";
import {
  Code2,
  Palette,
  GraduationCap,
  Scale,
  BriefcaseBusiness,
  ChartColumn,
  Megaphone,
  Search,
  Workflow,
  Sparkles,
  KeyRound,
  Plus,
  ShieldCheck,
  LockKeyhole,
  Trash2,
  Check,
  SlidersHorizontal,
} from "lucide-react";
import {
  catalog,
  profileNames,
  modelOptions,
  type Agent,
  type Link,
  type MaestroState,
  type MaestroAction,
  type Preferences,
  type Saved,
} from "@arturo/contracts";
import { localRequest, errorText, LocalError } from "./account";
import { Mark } from "./agents";

const profiles = [
  [
    Code2,
    "Software",
    ["ChatGPT", "Implementação"],
    ["Claude", "Arquitetura"],
    ["DeepSeek", "Revisão de código"],
  ],
  [
    Palette,
    "Branding",
    ["Claude", "Voz da marca"],
    ["Gemini", "Análise visual"],
    ["ChatGPT", "Guia de identidade"],
  ],
  [
    GraduationCap,
    "Acadêmico",
    ["Perplexity", "Busca de fontes"],
    ["Claude", "Revisão crítica"],
    ["Gemini", "Síntese de artigos"],
  ],
  [
    Scale,
    "Jurídico",
    ["Claude", "Leitura de contratos"],
    ["Perplexity", "Pesquisa de legislação"],
    ["ChatGPT", "Minuta para revisão"],
  ],
  [
    BriefcaseBusiness,
    "Negócios",
    ["ChatGPT", "Plano de negócio"],
    ["Gemini", "Análise de mercado"],
    ["Manus", "Plano de ação"],
  ],
  [
    ChartColumn,
    "Dados",
    ["DeepSeek", "Cálculos e código"],
    ["ChatGPT", "Análise de cenários"],
    ["Gemini", "Revisão dos dados"],
  ],
  [
    Megaphone,
    "Marketing",
    ["Grok", "Tendências"],
    ["Claude", "Linha editorial"],
    ["ChatGPT", "Campanhas"],
  ],
  [
    Search,
    "Mercado",
    ["Perplexity", "Fontes do setor"],
    ["Grok", "Sinais de demanda"],
    ["Gemini", "Concorrência"],
  ],
  [
    Workflow,
    "Operações",
    ["Manus", "Plano de execução"],
    ["Mistral", "Classificação"],
    ["ChatGPT", "Processos"],
  ],
] as const;
const empty: MaestroState = { accounts: [], enabled: [], saved: null };
const initial: Preferences = {
  profile: profileNames[0],
  primary: "auto",
  models: Object.fromEntries(catalog.map((a) => [a, "Automático"])) as Preferences["models"],
};
function Instructions({ link }: { link: Link }) {
  const claude = link.provider === "Claude";
  const path = `"$HOME/.local/share/arturo/profiles/${link.id}"`;
  const cmd =
    (claude ? "CLAUDE_CONFIG_DIR=" : "CODEX_HOME=") +
    path +
    (claude ? " claude auth login" : " codex login");
  return (
    <details className="loginHelp">
      <summary>Como entrar nesta conta</summary>
      <p>
        No terminal do seu computador pessoal, execute o comando abaixo com a CLI oficial. Conclua o
        login no fornecedor e volte para verificar.
      </p>
      <code>{link.id === "default" ? "codex login" : `mkdir -p -m 700 ${path} && ${cmd}`}</code>
    </details>
  );
}
export function Maestro({
  username,
  leave,
  apply,
  simulate,
  currentTeam,
}: {
  currentTeam: Agent[];
  username?: string;
  leave?: () => void;
  apply: (value: Saved | null) => void;
  simulate?: (agents: Agent[]) => void;
}) {
  const preview = !!simulate;
  const [state, setState] = useState(empty);
  const [draft, edit] = useState(() => {
    if (!preview) return initial;
    const match = profiles.findIndex(([, , a, b, c]) =>
      [a, b, c].every(([name], index) => name === currentTeam[index]),
    );
    return { ...initial, profile: profileNames[match] ?? initial.profile };
  });
  const [verified, setVerified] = useState<string[]>([]);
  const [provider, setProvider] = useState<Agent>("Claude");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(!!username);
  const [error, warn] = useState("");
  const [success, notify] = useState("");
  const [adding, show] = useState(false);
  const [removing, remove] = useState("");
  useEffect(() => {
    if (!username || preview) return;
    let active = true;
    localRequest<MaestroState>("maestro", { action: "list" }, username)
      .then((s) => {
        if (!active) return;
        setState(s);
        edit(s.saved?.preferences ?? initial);
      })
      .catch((e) => {
        if (active) warn(errorText(e));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [username, preview]);
  const index = profileNames.indexOf(draft.profile);
  const [, , first, second, third] = profiles[index];
  const team = [first, second, third];
  const order: Agent[] = Array.from(new Set([...team.map((t) => t[0]), ...catalog]));
  const online = state.accounts.filter((a) => verified.includes(a.id));
  const chosen =
    draft.primary === "auto"
      ? order.map((name) => online.find((a) => a.provider === name)).find(Boolean)
      : online.find((a) => a.id === draft.primary);
  function change(patch: Partial<Preferences>) {
    edit({ ...draft, ...patch });
    notify("");
    warn("");
  }
  async function send(input: MaestroAction) {
    if (!username || busy) return;
    setBusy(true);
    warn("");
    notify("");
    try {
      const s = await localRequest<MaestroState>("maestro", input, username);
      setState(s);
      apply(s.saved);
      const id = s.verified;
      setVerified((old) =>
        s.accounts.filter((a) => old.includes(a.id) || a.id === id).map((a) => a.id),
      );
      if (input.action === "add") {
        setLabel("");
        show(false);
        notify("Conta cadastrada. O login continua pendente.");
      }
      if (input.action === "remove") {
        if (input.id === draft.primary) edit({ ...draft, primary: "auto" });
        remove("");
        notify("Cadastro removido. A sessão da CLI permanece sob seu controle.");
      }
      if (input.action === "check") notify("Login confirmado pela CLI.");
      if (input.action === "save")
        notify("Perfil salvo. A escolha vale para as próximas simulações.");
    } catch (e) {
      if (e instanceof LocalError && e.status === 401) {
        leave?.();
        return;
      }
      if (input.action === "check" || input.action === "save") {
        const id = input.action === "check" ? input.id : input.account;
        setVerified((old) => old.filter((x) => x !== id));
      }
      warn(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const chooser = (
    <>
      <h2>
        <Sparkles /> Perfil de orquestração
      </h2>
      <p>
        {simulate
          ? "Escolha um perfil para montar sua equipe de simulação."
          : "Explore as sugestões e escolha quem conduz cada trabalho."}
      </p>
      <div className="profileGrid">
        {profiles.map(([Icon, label], i) => (
          <button
            type="button"
            key={label}
            aria-label={profileNames[i]}
            aria-pressed={index === i}
            onClick={() => change({ profile: profileNames[i] })}
          >
            <Icon />
            {label}
            {index === i && <Check />}
          </button>
        ))}
      </div>
    </>
  );
  const suggestion = (
    <div className="recommend" aria-live="polite">
      <h3>{draft.profile}</h3>
      {team.map(([name, role], i) => (
        <div key={name}>
          <Mark name={name} />
          <b>{name}</b>
          <span>{role}</span>
          {!i && (
            <small>
              <span>Sugestão </span>principal
            </small>
          )}
        </div>
      ))}
      {index === 3 && <p>Um advogado deve validar a legislação, a jurisdição e a minuta.</p>}
      {index === 2 && <p>Confira as fontes originais e as normas de autoria da instituição.</p>}
    </div>
  );
  if (simulate)
    return (
      <div className="maestro teamPreview">
        <section className="card">{chooser}</section>
        <section className="card">
          {suggestion}
          <button
            type="button"
            className="primary w-full"
            onClick={() => simulate(team.map(([name]) => name))}
          >
            Usar equipe na simulação
          </button>
        </section>
      </div>
    );
  return (
    <div className="maestro">
      <div className="maestroMain">
        <section className="card">
          {chooser}
          {suggestion}
        </section>
        <section className="card models">
          <h2>
            <SlidersHorizontal /> Modelo por IA
          </h2>
          <p>Preferências para simulação. A disponibilidade depende do plano e do fornecedor.</p>
          {catalog.map((name) => (
            <label key={name}>
              <Mark name={name} />
              <b>{name}</b>
              <select
                aria-label={`Modelo de ${name}`}
                value={draft.models[name]}
                onChange={(e) => change({ models: { ...draft.models, [name]: e.target.value } })}
              >
                {["Automático", ...modelOptions[name]].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          ))}
        </section>
      </div>
      <div className="maestroSide">
        <section className="card">
          <h2>
            <Sparkles /> IA principal
          </h2>
          <p>O modo automático prioriza as sugestões do perfil entre as contas verificadas.</p>
          <select
            aria-label="IA principal"
            value={draft.primary}
            onChange={(e) => change({ primary: e.target.value })}
          >
            <option value="auto">Automático</option>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id} disabled={!verified.includes(a.id)}>
                {a.provider} · {a.label}
                {verified.includes(a.id) ? "" : " (pendente)"}
              </option>
            ))}
          </select>
          <div className="gate">
            {chosen ? (
              <>
                <ShieldCheck />
                {chosen.provider} · {chosen.label}
              </>
            ) : (
              <>
                <LockKeyhole />
                {online.length
                  ? "Verifique a conta principal ou escolha Automático."
                  : "Confirme o login de pelo menos uma conta de IA para salvar o perfil."}
              </>
            )}
          </div>
          <button
            type="button"
            disabled={busy || !chosen}
            className="primary w-full"
            onClick={() =>
              chosen && send({ action: "save", preferences: draft, account: chosen.id })
            }
          >
            Salvar perfil
          </button>
          {state.saved && (
            <p>
              Perfil salvo · {state.saved.preferences.profile} · {state.saved.provider}
            </p>
          )}
          {success && <p role="status">{success}</p>}
          {error && <p role="alert">{error}</p>}
        </section>
        <section className="card accountList">
          <h2>
            <KeyRound /> Contas de IA
          </h2>
          <p>
            {username
              ? "Cadastre contas pessoais ou de trabalho separadamente."
              : "Entre no Arturo local para cadastrar e verificar contas."}
          </p>
          {state.accounts.map((a) => {
            const supported = a.provider === "ChatGPT" || a.provider === "Claude";
            const enabled = a.id === "default" || state.enabled.includes(a.provider);
            return (
              <article key={a.id}>
                <div>
                  <Mark name={a.provider} />
                  <b>
                    {a.provider} · {a.label}
                  </b>
                  {a.id !== "default" && (
                    <button
                      type="button"
                      className="icon ml-auto"
                      aria-label={`Remover ${a.label}`}
                      onClick={() => remove(a.id)}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
                {removing === a.id ? (
                  <>
                    <p>
                      Remover o cadastro e o perfil vinculado? Isso não encerra o login no
                      fornecedor.
                    </p>
                    <button type="button" onClick={() => remove("")}>
                      Cancelar
                    </button>{" "}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => send({ action: "remove", id: a.id })}
                    >
                      Confirmar remoção
                    </button>
                  </>
                ) : (
                  <>
                    <small>
                      {verified.includes(a.id)
                        ? "Login verificado"
                        : !supported
                          ? "Somente simulação · sem verificador"
                          : enabled
                            ? "Login pendente"
                            : "Verificação desativada no servidor"}
                    </small>
                    {enabled && (
                      <>
                        <Instructions link={a} />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => send({ action: "check", id: a.id })}
                        >
                          Verificar {a.label}
                        </button>
                      </>
                    )}
                  </>
                )}
              </article>
            );
          })}
          {adding ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send({ action: "add", provider, label });
              }}
            >
              <label>
                Fornecedor
                <select value={provider} onChange={(e) => setProvider(e.target.value as Agent)}>
                  {catalog.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              <label>
                Apelido da conta
                <input
                  required
                  maxLength={32}
                  placeholder="Ex. Trabalho"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
              <p>Use apenas um apelido. Nunca informe senha, e-mail ou chave.</p>
              <button className="primary" type="submit" disabled={busy || !label.trim()}>
                Cadastrar
              </button>{" "}
              <button type="button" onClick={() => show(false)}>
                Cancelar
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="addLink"
              disabled={!username || busy}
              onClick={() => show(true)}
            >
              <Plus />
              Adicionar conta
            </button>
          )}
          {username && !state.enabled.length && (
            <p>
              Para verificar contas extras, habilite os caminhos das CLIs oficiais no servidor
              pessoal. Apenas Codex e Claude Code têm verificação nesta versão.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
