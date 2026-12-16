import { X } from "lucide-react";
import { useRef, useEffect, type ReactNode } from "react";
export function Dialog({
  title,
  close,
  busy = false,
  children,
}: {
  title: string;
  close: () => void;
  busy?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-heading"
      aria-busy={busy}
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <header className="row">
        <h2 id="modal-heading">{title}</h2>
        <button type="button" className="icon" aria-label="Fechar" disabled={busy} onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Toggle({ on, label, change }: { on: boolean; label: string; change: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="row toggle" onClick={change}>
      <span>{label}</span>
      <i />
    </button>
  );
}
