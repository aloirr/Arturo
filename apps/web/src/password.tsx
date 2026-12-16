import { useId, useState } from "react";
import { Check, Circle, Eye, EyeOff } from "lucide-react";
import { newPassword, passwordRules, passwordMax, changePassword } from "@arturo/contracts";
import { Dialog } from "@arturo/ui";
import { errorText, localRequest, LocalError } from "./client";

export function PasswordField({
  label,
  name,
  newValue = false,
  changed,
  describedBy,
}: {
  label: string;
  name: string;
  newValue?: boolean;
  changed?: (value: string) => void;
  describedBy?: string;
}) {
  const [visible, reveal] = useState(false);
  const id = useId();
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input
          id={id}
          name={name}
          required
          type={visible ? "text" : "password"}
          autoComplete={newValue ? "new-password" : "current-password"}
          onChange={
            changed
              ? (e) => {
                  e.currentTarget.removeAttribute("aria-invalid");
                  changed(e.currentTarget.value);
                }
              : undefined
          }
          aria-describedby={describedBy}
          autoCapitalize="none"
          spellCheck={false}
        />
        <button
          type="button"
          className="icon"
          onClick={() => reveal(!visible)}
          aria-label={`${visible ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </>
  );
}

export function NewPasswords({ confirm = true }: { confirm?: boolean }) {
  const [value, change] = useState("");
  const id = useId();
  const valid = newPassword.safeParse(value).success;
  return (
    <>
      <PasswordField
        name="password"
        label={confirm ? "Nova senha" : "Senha"}
        newValue
        changed={change}
        describedBy={id}
      />
      <div className="password-guide" id={id} aria-live="polite">
        {valid ? (
          <span className="met">
            <Check aria-hidden="true" /> A senha atende às regras.
          </span>
        ) : (
          <>
            <strong>A senha precisa ter</strong>
            <ul>
              {passwordRules.map((rule) => {
                const met = rule.valid(value);
                return (
                  <li key={rule.text} className={met ? "met" : ""}>
                    {met ? <Check aria-label="Atendido" /> : <Circle aria-label="Falta" />}
                    {rule.text}
                  </li>
                );
              })}
            </ul>
            {value.trim() !== value && <span>Retire os espaços do início e do fim.</span>}
            {[...value].length > passwordMax && <span>Use até {passwordMax} caracteres.</span>}
          </>
        )}
      </div>
      {confirm && <PasswordField name="confirmation" label="Confirme a senha" newValue />}
    </>
  );
}

export function inputError(
  form: HTMLFormElement,
  issues: readonly { path: PropertyKey[]; message: string }[],
) {
  const item = issues[0];
  const field = form.elements.namedItem(String(item.path[0]));
  if (field instanceof HTMLInputElement) {
    field.focus();
    if (
      field.name === "password" &&
      form.querySelector(".password-guide") &&
      !newPassword.safeParse(field.value).success
    ) {
      field.setAttribute("aria-invalid", "true");
      return "";
    }
  }
  if (item.path[0] === "username")
    return "Use de 3 a 32 caracteres. Comece com letra ou número e use apenas letras sem acento, números, ponto, hífen ou sublinhado.";
  if (item.path[0] === "email") return "Confira o endereço de e-mail.";
  return item.message;
}

export function ChangePassword({ username, expired }: { username: string; expired: () => void }) {
  const [open, show] = useState(false);
  const [busy, wait] = useState(false);
  const [saved, done] = useState(false);
  const [error, warn] = useState("");
  return (
    <>
      <button
        className="choice"
        type="button"
        onClick={() => {
          show(true);
          warn("");
          done(false);
        }}
      >
        Alterar senha
      </button>
      {saved && <p role="status">Senha alterada. As outras sessões foram encerradas.</p>}
      {open && (
        <Dialog title="Alterar senha" busy={busy} close={() => show(false)}>
          <form
            className="security-form"
            method="post"
            onInput={() => warn("")}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const input = changePassword.safeParse(
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              if (!input.success) return warn(inputError(e.currentTarget, input.error.issues));
              wait(true);
              warn("");
              try {
                await localRequest("password", input.data, username);
                done(true);
                show(false);
              } catch (err) {
                if (err instanceof LocalError && err.status === 401) expired();
                else warn(errorText(err));
              } finally {
                wait(false);
              }
            }}
          >
            <PasswordField name="current" label="Senha atual" />
            <NewPasswords />
            {error && <p role="alert">{error}</p>}
            <div className="row security-actions">
              <button type="submit" className="primary" disabled={busy}>
                {busy ? "Salvando…" : "Salvar senha"}
              </button>
              <button type="button" disabled={busy} onClick={() => show(false)}>
                Cancelar
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
