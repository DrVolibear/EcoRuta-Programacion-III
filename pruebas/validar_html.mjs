// Valida el HTML con el Nu Html Checker (vnu), el mismo motor de validator.w3.org/nu.
// Revisa index.html tal como está en disco y el DOM ya generado con los datos de demostración.
// Requisitos: Java y el paquete vnu-jar (npm i --no-save vnu-jar). No forma parte de la aplicación.
// Uso: node pruebas/validar_html.mjs [carpeta-del-proyecto]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { chromium, servir, abrir, raizPorDefecto, tmp } from "./lib.mjs";

const RAIZ = path.resolve(process.argv[2] || process.env.RAIZ || raizPorDefecto());
let jar;
for (const base of [import.meta.url, path.join(process.cwd(), "x.js")]) {
  try { jar = createRequire(base).resolve("vnu-jar/build/dist/vnu.jar"); break; } catch {}
}
if (!jar) { console.error("Falta vnu-jar: ejecute «npm i --no-save vnu-jar»."); process.exit(2); }

function validar(archivo) {
  try {
    execFileSync("java", ["-jar", jar, "--format", "text", archivo], { stdio: "pipe" });
    return "sin errores ni advertencias";
  } catch (e) {
    return String(e.stderr || e.stdout).split("\n").filter((l) => /^(Error|Warning|Info)/.test(l)).join("\n");
  }
}

// 1) Archivo estático
const r1 = validar(path.join(RAIZ, "index.html"));
console.log("index.html:", r1);

// 2) DOM generado con los datos de demostración, recorriendo todas las vistas
const srv = await servir(RAIZ, 8834);
const browser = await chromium.launch();
const URL = "http://127.0.0.1:8834/index.html";
const { page } = await abrir(browser, URL);
await page.click('[data-vista="configuracion"]');
await Promise.all([
  page.waitForEvent("load"),
  (async () => { await page.click("#cargarDemo"); await page.click('#dialogoConfirmacion button[value="confirm"]'); })(),
]);
await page.waitForSelector("#aplicacion:not([hidden])");
const vistas = await page.$$eval("[data-vista]", (b) => [...new Set(b.map((x) => x.dataset.vista))]);
for (const v of vistas) { await page.click(`[data-vista="${v}"]`).catch(() => {}); await page.waitForTimeout(150); }
const salida = tmp("dom_generado.html");
fs.writeFileSync(salida, "<!DOCTYPE html>\n" + (await page.evaluate(() => document.documentElement.outerHTML)));
await browser.close();
srv.close();
const r2 = validar(salida);
console.log("DOM generado (" + vistas.length + " vistas):", r2);
process.exit(r1.startsWith("sin errores") && !/^Error/m.test(r2) ? 0 : 1);
