import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import {
  codeMinutes,
  confirmAccess,
  credentials,
  email,
  enrollment,
  personalLogin,
  resendSeconds,
  serviceLogin,
  type LoginResult,
} from "@arturo/contracts";
import { errorText, localRequest } from "./client";
import { inputError, NewPasswords, PasswordField } from "./password";

type Step = "login" | "register" | "create" | "verify";

export function Entry({
  service,
  allowRegistration,
  message,
  enter,
}: {
  service: boolean;
  allowRegistration: boolean;
  message: string;
  enter: (username: string, created: boolean) => Promise<void>;
}) {
  const [step, go] = useState<Step>("login");
  const [address, remember] = useState("");
  const [busy, wait] = useState(false);
  const [error, warn] = useState(message);
  const [cooldown, count] = useState(0);
  const deadline = useRef(0);
  const [resent, notify] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const creation = step === "create";
  const verify = step === "verify";
  const register = step === "register";
  const login = step === "login";
  const previousStep = useRef(step);
  useLayoutEffect(() => {
    if (step === previousStep.current) return;
    previousStep.current = step;
    form.current?.querySelector<HTMLInputElement>("input:not([readonly])")?.focus();
  }, [step]);
  useEffect(() => {
    if (!cooldown) return;
    const tick = () => count(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    const timer = setTimeout(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [cooldown]);
  function startCountdown() {
    deadline.current = Date.now() + resendSeconds * 1000;
    count(resendSeconds);
  }
  function move(next: Step) {
    warn("");
    go(next);
    notify(false);
  }
  async function resend() {
    if (cooldown || busy) return;
    wait(true);
    warn("");
    notify(false);
    try {
      await localRequest("first-access/resend", {});
      form.current?.reset();
      form.current?.querySelector("input")?.focus();
      startCountdown();
      notify(true);
    } catch (err) {
      warn(errorText(err));
    } finally {
      wait(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    wait(true);
    warn("");
    notify(false);
    try {
      let result: LoginResult;
      if (verify) {
        const input = confirmAccess.safeParse(values);
        if (!input.success) return warn("Digite os seis números do código.");
        result = await localRequest("first-access/confirm", input.data);
      } else {
        const contract = service
          ? login
            ? serviceLogin
            : enrollment
          : login
            ? personalLogin
            : credentials;
        const input = contract.safeParse(values);
        if (!input.success) return warn(inputError(e.currentTarget, input.error.issues));
        if ("email" in input.data) remember(input.data.email);
        if (creation) {
          await localRequest("first-access", input.data);
          startCountdown();
          move("verify");
          return;
        }
        result = await localRequest(register ? "register" : "login", input.data);
      }
      if ("firstAccess" in result) {
        move("create");
        return;
      }
      try {
        await enter(result.username, register);
      } catch (err) {
        if (!verify) throw err;
        move("login");
        warn("Senha confirmada. Entre com a nova senha para abrir seu espaço.");
      }
    } catch (err) {
      warn(errorText(err));
    } finally {
      wait(false);
    }
  }
  const title = verify
    ? "Confirme seu e-mail"
    : creation
      ? "Crie sua senha"
      : register
        ? service
          ? "Crie sua conta"
          : "Crie sua conta local"
        : "Acesse seu espaço";
  const action = verify
    ? "Confirmar e entrar"
    : creation
      ? "Enviar código"
      : register
        ? "Criar conta"
        : "Entrar";
  return (
    <form
      key={step}
      ref={form}
      className="security-form"
      method="post"
      onInput={() => warn("")}
      onSubmit={submit}
    >
      <h1>{title}</h1>
      <p>
        {verify ? (
          <>
            Digite o código de seis dígitos enviado para <strong>{address}</strong>. Ele vale por{" "}
            {codeMinutes} minutos.
          </>
        ) : creation ? (
          "Vamos enviar o código por e-mail."
        ) : register ? (
          "Crie uma senha exclusiva para o Arturo."
        ) : (
          "Entre para retomar seus projetos e simulações."
        )}
      </p>
      {verify ? (
        <label>
          Código de confirmação
          <input
            required
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            spellCheck={false}
          />
        </label>
      ) : (
        <>
          {service ? (
            <label>
              E-mail
              <input
                name="email"
                type="email"
                autoComplete="username"
                inputMode="email"
                required
                autoCapitalize="none"
                spellCheck={false}
                readOnly={creation}
                defaultValue={address}
                placeholder="seu@email.com"
              />
            </label>
          ) : (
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
          )}
          {login ? (
            <PasswordField label="Senha" name="password" />
          ) : (
            <NewPasswords confirm={service} />
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {resent && <p role="status">Novo código enviado. Use o mais recente.</p>}
      <button className="primary" disabled={busy} type="submit">
        {busy ? "Aguarde…" : action}
        <ArrowRight aria-hidden="true" />
      </button>
      {verify && (
        <button type="button" className="link" disabled={busy || cooldown > 0} onClick={resend}>
          {cooldown ? `Reenviar em ${cooldown} s` : "Reenviar código"}
        </button>
      )}
      {login && !allowRegistration && (
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={() => {
            const field = form.current?.querySelector<HTMLInputElement>('input[name="email"]');
            const input = email.safeParse(field?.value);
            if (!input.success) {
              warn("Informe seu e-mail para criar a senha.");
              field?.focus();
              return;
            }
            remember(input.data);
            move("create");
          }}
        >
          Primeiro acesso
        </button>
      )}
      {(allowRegistration || !login) && (
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={() => move(login ? "register" : "login")}
        >
          {login
            ? service
              ? "Criar conta no servidor"
              : "Criar conta local"
            : register
              ? "Já tenho conta"
              : "Voltar ao login"}
        </button>
      )}
    </form>
  );
}
