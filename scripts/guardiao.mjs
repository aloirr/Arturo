export function ownerOf(map, path) {
  if (
    !path ||
    path.startsWith("/") ||
    path.split("/").some((p) => p === "." || p === ".." || p === "") ||
    path.includes("\\")
  )
    return;
  const matches = Object.entries(map).filter(([, paths]) =>
    paths.some((rule) => (rule.endsWith("/") ? path.startsWith(rule) : path === rule)),
  );
  return matches.length === 1 ? matches[0][0] : undefined;
}
export function check(map, path, owner) {
  const actual = ownerOf(map, path);
  if (!actual || (owner && actual !== owner))
    throw Error(`Responsável inválido ou ambíguo em ${path}`);
  if (/(^|\/)(\.env.*|.*\.(key|pem|p12|pfx|jks|keystore)|id_(rsa|ed25519)|\.pgpass|credentials\.json)$/i.test(path)) throw Error("Material sensível proibido");
  if (path.startsWith(".github/workflows/")) throw Error("Actions fora do escopo aprovado");
  return actual;
}
