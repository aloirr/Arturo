import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ArrowRight, ShieldCheck, Eye, EyeOff } from "lucide-react";
import { credentials, type Workspace } from "@arturo/contracts";
import { Logo } from "./agents";

export const service = document.documentElement.dataset.arturo === "service";
const allowRegistration = !service || document.documentElement.dataset.registration === "open";

type Draft = { username: string; project: string; revision: number; text: string };
export type NoteMemory = RefObject<Draft | null>;

export function discardDraft(draft?: NoteMemory, hasRequest = false) {
  if (!draft?.current && !hasRequest) return true;
  const message = hasRequest
    ? "Descartar o pedido, o horário e as mudanças não salvas no caderno?"
    : "Descartar as alterações no caderno?";
  if (!confirm(message)) return false;
  if (draft) draft.current = null;
  return true;
}

export class LocalError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function localRequest<T>(path: string, body?: object, username?: string): Promise<T> {
  const response = await fetch(`/v1/${path}`, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "x-arturo": "local",
      ...(username ? { "x-arturo-user": username } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json();
  if (!response.ok) throw new LocalError(result.message, response.status);
  return result;
}
export const errorText = (err: unknown) =>
  err instanceof LocalError
    ? err.message
    : "Sem resposta do Arturo. Confira a conexão e tente novamente.";

export function Account({
  children,
}: {
  children: (data: Workspace, leave: () => void, draft: NoteMemory) => ReactNode;
}) {
  const [data, setData] = useState<Workspace>();
  // A memória da aba sobrevive à expiração da sessão, sem gravar o texto no navegador.
  const draft = useRef<Draft | null>(null);
  const [loading, load] = useState(true);
  const [register, setRegister] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [visible, reveal] = useState(false);
  useEffect(() => {
    const protect = (event: BeforeUnloadEvent) => {
      if (draft.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", protect);
    localRequest<Workspace>("workspace")
      .then(setData)
      .catch((e) => {
        if (!(e instanceof LocalError && e.status === 401)) warn(errorText(e));
      })
      .finally(() => load(false));
    return () => window.removeEventListener("beforeunload", protect);
  }, []);
  if (data)
    return children(
      data,
      () => {
        setData(undefined);
        setRegister(false);
        warn(
          draft.current
            ? "Sessão encerrada. Entre com a mesma conta para recuperar o rascunho nesta aba."
            : "",
        );
        reveal(false);
      },
      draft,
    );
  const action = register ? "Criar conta" : "Entrar";
  return (
    <main className="app auth">
      <section className="card login">
        <div className="row">
          <Logo />
          <small>
            <ShieldCheck /> {service ? "Servidor" : "Local"}
          </small>
        </div>
        <svg className="score" viewBox="0 0 450 82" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="stroke">
              <stop stopColor="#11b998" />
              <stop offset=".55" stopColor="#2661fa" />
              <stop offset="1" stopColor="#9252ed" />
            </linearGradient>
          </defs>
          {Array.from({ length: 30 }, (_, i) => i).map((n) => (
            <path
              key={n}
              fill="none"
              stroke="url(#stroke)"
              strokeOpacity=".44"
              d={`M-10 ${64 - n} C120 ${-36 + n * 5} 143 ${119 - n * 3} 228 42 S358 ${-30 + n * 5} 460 ${56 - n}`}
            />
          ))}
        </svg>
        {loading ? (
          <p>Verificando sessão…</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const input = credentials.safeParse(
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              if (!input.success) {
                warn(
                  "Use um nome de 3 a 32 caracteres (letras sem acento, números, ponto, hífen ou _) e uma senha com pelo menos 12 caracteres, letra e símbolo.",
                );
                return;
              }
              wait(true);
              warn("");
              try {
                await localRequest(register ? "register" : "login", input.data);
                const next = await localRequest<Workspace>(
                  "workspace",
                  undefined,
                  input.data.username,
                );
                const saved = draft.current;
                if (
                  saved &&
                  (register ||
                    saved.username !== next.username ||
                    !next.projects.includes(saved.project))
                )
                  draft.current = null;
                setData(next);
              } catch (err) {
                warn(errorText(err));
              } finally {
                wait(false);
              }
            }}
          >
            <h1>
              {register
                ? service
                  ? "Crie sua conta"
                  : "Crie sua conta local"
                : "Acesse seu espaço"}
            </h1>
            <p>
              {register
                ? "Crie uma senha exclusiva para o Arturo."
                : "Entre para retomar seus projetos e simulações."}
            </p>
            <label>
              Usuário
              <input
                name="username"
                required
                autoComplete="username"
                minLength={3}
                maxLength={32}
                placeholder="Seu usuário no Arturo"
                autoCapitalize="none"
              />
            </label>
            <label htmlFor="password">Senha</label>
            <div className="password">
              <input
                id="password"
                name="password"
                required
                type={visible ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                minLength={12}
                maxLength={128}
              />
              <button
                type="button"
                className="icon"
                onClick={() => reveal(!visible)}
                aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {register && <small>Use 12 ou mais caracteres, uma letra e um símbolo.</small>}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy} type="submit">
              {busy ? "Aguarde…" : action}
              <ArrowRight />
            </button>
            {allowRegistration && (
              <button
                className="link"
                type="button"
                disabled={busy}
                onClick={() => {
                  setRegister(!register);
                  warn("");
                  reveal(false);
                }}
              >
                {register
                  ? "Já tenho conta"
                  : service
                    ? "Criar conta no servidor"
                    : "Criar conta local"}
              </button>
            )}
          </form>
        )}
      </section>
      <small>
        {service ? "Seus dados ficam no servidor do Arturo." : "Os dados ficam neste computador."}{" "}
        As IAs são simuladas.
      </small>
    </main>
  );
}
