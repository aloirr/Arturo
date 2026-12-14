import { readFileSync, appendFileSync } from "node:fs";
const notices = readFileSync("AVISOS.txt", "utf8");
appendFileSync("apps/web/dist/index.html", `\n<!--\n${notices.replaceAll("--", "—")}\n-->\n`);
