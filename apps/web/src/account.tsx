import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ShieldCheck } from "lucide-react";
import { Entry } from "./entry";
import { LocalError, errorText, localRequest } from "./client";
import type { Workspace } from "@arturo/contracts";
import { Logo } from "./agents";
export { LocalError, errorText, localRequest } from "./client";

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

export function Account({
  children,
}: {
  children: (data: Workspace, leave: (message?: string) => void, draft: NoteMemory) => ReactNode;
}) {
  const [data, setData] = useState<Workspace>();
  // A memória da aba sobrevive à expiração da sessão, sem gravar o texto no navegador.
  const draft = useRef<Draft | null>(null);
  const [loading, load] = useState(true);
  const [error, warn] = useState("");
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const colors = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setDark(colors.matches);
    colors.addEventListener("change", sync);
    return () => colors.removeEventListener("change", sync);
  }, []);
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
      (message) => {
        setData(undefined);
        warn(
          draft.current
            ? "Sessão encerrada. Entre com a mesma conta para recuperar o rascunho nesta aba."
            : (message ?? ""),
        );
      },
      draft,
    );
  return (
    <main className={dark ? "app auth dark" : "app auth"}>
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
          <Entry
            service={service}
            allowRegistration={allowRegistration}
            message={error}
            enter={async (username, created) => {
              const next = await localRequest<Workspace>("workspace", undefined, username);
              const saved = draft.current;
              if (
                saved &&
                (created ||
                  saved.username !== next.username ||
                  !next.projects.includes(saved.project))
              )
                draft.current = null;
              setData(next);
            }}
          />
        )}
      </section>
      <small>
        {service ? "Seus dados ficam no servidor do Arturo." : "Os dados ficam neste computador."}{" "}
        As IAs são simuladas.
      </small>
    </main>
  );
}
