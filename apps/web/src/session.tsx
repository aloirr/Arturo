import { useEffect, useRef, useState } from "react";
import { idleSeconds, type SessionTime } from "@arturo/contracts";
import { LocalError, localRequest } from "./client";

export function SessionWatch({
  username,
  leave,
}: {
  username: string;
  leave: (message?: string) => void;
}) {
  const [notice, show] = useState<"idle" | "limit">();
  const [failed, report] = useState(false);
  const update = useRef<() => void>(() => {});
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let disposed = false,
      busy = false,
      warning = false;
    let touched = Date.now();
    let deadline = touched + idleSeconds * 1000;
    let timer: ReturnType<typeof setTimeout>;
    function schedule(delay: number) {
      clearTimeout(timer);
      timer = setTimeout(() => check(false), delay);
    }
    async function check(touch: boolean) {
      if (disposed || busy) return;
      busy = true;
      const now = Date.now();
      try {
        const time = await localRequest<SessionTime>("session", touch ? {} : undefined, username);
        if (disposed) return;
        if (touch) touched = now;
        const seconds = Math.min(time.idle, time.remaining);
        deadline = now + seconds * 1000;
        warning = seconds <= 120;
        report(false);
        show(warning ? (time.remaining <= 120 ? "limit" : "idle") : undefined);
        schedule(Math.max(500, deadline - Date.now() - (warning ? 0 : 120000)));
      } catch (err) {
        if (disposed) return;
        if ((err instanceof LocalError && err.status === 401) || Date.now() >= deadline) {
          leave("Sua sessão expirou. Entre novamente.");
          return;
        }
        report(true);
        schedule(Math.min(15000, deadline - Date.now()));
      } finally {
        busy = false;
      }
    }
    const activity = () => {
      if (!warning && Date.now() - touched >= 300000) void check(true);
    };
    const visible = () => {
      if (!document.hidden) void check(false);
    };
    update.current = () => void check(true);
    void check(false);
    const events = ["keydown", "pointerdown", "wheel", "touchstart"];
    for (const name of events) window.addEventListener(name, activity, { passive: true });
    document.addEventListener("visibilitychange", visible);
    return () => {
      disposed = true;
      clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, activity);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [username, leave]);
  useEffect(() => {
    const node = dialog.current;
    if (notice) node?.showModal();
    return () => node?.close();
  }, [notice]);
  if (!notice) return null;
  return (
    <dialog ref={dialog} aria-labelledby="session-title" onCancel={() => show(undefined)}>
      <h2 id="session-title">Sua sessão vai expirar</h2>
      <p>
        {notice === "idle"
          ? "Continue para manter o acesso."
          : "Salve seu trabalho. Em até dois minutos, será preciso entrar novamente."}
      </p>
      {failed && <p role="alert">Confira sua conexão e tente novamente.</p>}
      <div className="row security-actions">
        {notice === "idle" && (
          <button type="button" className="primary" onClick={() => update.current()}>
            Continuar
          </button>
        )}
        <button
          type="button"
          className={notice === "limit" ? "primary" : undefined}
          onClick={() => show(undefined)}
        >
          Voltar ao painel
        </button>
      </div>
    </dialog>
  );
}
