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
