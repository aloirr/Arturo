import { useState } from "react";
import {
  ChevronRight,
  CircleCheck,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { type Agent, type Diagnostic, diagnostic, catalog } from "@arturo/contracts";
import { Mark } from "./agents";
import { service, errorText, localRequest, LocalError } from "./account";

const labels: Record<Diagnostic["status"], string> = {
  disabled: "Diagnóstico desativado para esta conta",
  signedOut: "Sem login no Codex CLI",
  chatgpt: "Login ChatGPT detectado na CLI",
  other: "Outro método de login · bloqueado",
  unknown: "Método de login não reconhecido",
  unavailable: "Não foi possível consultar o Codex CLI",
};

export function Connections({
  username,
  leave,
  manage,
  select,
}: {
  username?: string;
  leave?: () => void;
  manage: () => void;
  select: (agent: Agent) => void;
}) {
  const [status, setStatus] = useState<Diagnostic["status"]>();
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  async function check() {
    if (!username || busy) return;
    wait(true);
    setStatus(undefined);
    warn("");
    try {
      const result = diagnostic.parse(await localRequest("connections/codex", {}, username));
      setStatus(result.status);
    } catch (err) {
      if (err instanceof LocalError && err.status === 401) leave?.();
      else warn(errorText(err));
    } finally {
      wait(false);
    }
  }
  const vendors: Record<Agent, string> = {
    ChatGPT: "OpenAI · Codex CLI",
    Claude: "Anthropic · Claude Code",
    Gemini: "Google · Gemini",
    Grok: "xAI",
    DeepSeek: "DeepSeek",
    Manus: "Manus AI",
    Mistral: "Mistral AI",
    Perplexity: "Perplexity AI",
  };
  return (
    <div className="connections">
      <section className="card linksBox">
        <div className="row">
          <h2>{service ? "Simulador" : "Conexões"}</h2>
          <button type="button" className="manage" onClick={manage}>
            {service ? "Montar equipe" : "Gerir contas"} <ChevronRight />
          </button>
        </div>
        <p>
          {service
            ? "Escolha um agente para a próxima simulação."
            : "Escolha um agente para simular uma tarefa ou confira o login do Codex neste computador."}
        </p>
        {catalog.map((name) => (
          <article key={name}>
            <div className="identity">
              <Mark name={name} />
              <div>
                <h3>{name}</h3>
                {(!service || name !== vendors[name]) && <span>{vendors[name]}</span>}
              </div>
              <button type="button" aria-label={`Simular com ${name}`} onClick={() => select(name)}>
                Simular <ChevronRight />
              </button>
            </div>
            {service ? null : name === "ChatGPT" ? (
              <div className="probe">
                <div className="probeLine">
                  <span role="status">
                    <Terminal />
                    {!username
                      ? "Disponível no servidor local"
                      : busy
                        ? "Verificando…"
                        : status
                          ? labels[status]
                          : "Login ainda não verificado"}
                  </span>
                  {username && (
                    <button className="primary" type="button" disabled={busy} onClick={check}>
                      <RefreshCw /> Verificar login
                    </button>
                  )}
                </div>
                {error && <p role="alert">{error}</p>}
                <details key={status} open={status === "disabled" || status === "unavailable"}>
                  <summary>Como verificar o login</summary>
                  <p>
                    Use a versão local do Arturo no seu computador. Após criar a conta, configure
                    ARTURO_CODEX_USER e ARTURO_CODEX_BIN conforme o guia do projeto. Use apenas o
                    aplicativo oficial para entrar no Codex.
                  </p>
                  <p>
                    A verificação consulta <code>codex login status</code> somente quando
                    solicitada. O resultado não comprova saldo nem garante uso sem cobrança.
                  </p>
                </details>
              </div>
            ) : (
              <span className="inactive">
                <LockKeyhole />
                {name === "Claude" ? "Verificação de login no Maestro" : "Somente simulação"}
              </span>
            )}
          </article>
        ))}
      </section>
      <section className="card costBox">
        <div className="shield">
          <ShieldCheck />
        </div>
        <h2>Proteção de custos</h2>
        {!service && <p>Somente assinaturas existentes</p>}
        <ul>
          <li>
            <CircleCheck />
            {service ? "Simulações no Arturo" : "Simulações locais liberadas"}
          </li>
          {!service && (
            <li>
              <CircleCheck />
              Modelo offline opcional no Estúdio
            </li>
          )}
          <li>
            <LockKeyhole />
            Envio a provedores bloqueado
          </li>
          <li>
            <LockKeyhole />
            Compra de créditos bloqueada
          </li>
        </ul>
        <p>
          {service
            ? "As cotas da visão geral são ilustrativas."
            : "A verificação de login não libera uso externo. Após o limite do plano, pode haver consumo de créditos. As cotas da visão geral são ilustrativas."}
        </p>
      </section>
    </div>
  );
}
