import { expect, test } from "@playwright/test";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

test("RN-UI-02 valida imagens, links e gera o PDF independente do chat", async ({ page }) => {
  const dir = "docs/telas";
  const index = await readFile(join(dir, "README.md"), "utf8");
  const items = Array.from(index.matchAll(/^## \[([^\]]+)\]\(([a-z0-9-]+\.png)\)/gm));
  const files = items.map(([, , file]) => file);
  expect(files).toContain("celular.png");
  expect(files).toContain("painel.png");
  expect([...files].sort()).toEqual((await readdir(dir)).filter((f) => f.endsWith(".png")).sort());
  for (const [, target] of index.matchAll(/(?:\]\(|src=")([^")]+\.png)/g))
    expect(files).toContain(target);
  const slides: string[] = [];
  for (const [, title, file] of items) {
    const bytes = await readFile(join(dir, file));
    const src = `data:image/png;base64,${bytes.toString("base64")}`;
    const [width, height] = await page.evaluate(async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, src);
    expect(width).toBeGreaterThanOrEqual(360);
    expect(height).toBeGreaterThan(500);
    const name = `screen${slides.length}`;
    const label = title.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    slides.push(`<style>@page ${name} { size: ${width}px ${height + 64}px; margin: 0 }</style>
      <section style="page:${name}"><header><strong>Arturo</strong>${label}</header><img src="${src}" alt=""></section>`);
  }
  await page.setContent(`<!doctype html><html lang="pt-BR"><title>Arturo · Galeria de demonstração</title>
    <style>body{margin:0}header{height:64px;display:flex;align-items:center;gap:16px;padding:0 16px;color:#172236;font:15px sans-serif}strong{color:#245bf6;font-size:20px}img{display:block}section{break-after:page}section:last-child{break-after:auto}</style>
    <body>${slides.join("")}</body></html>`);
  const pdf = await page.pdf({
    path: "test-results/arturo.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(items.length);
});
