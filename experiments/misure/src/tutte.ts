/**
 * npm run misure: esegue tutte le misure e scrive il riepilogo in
 * experiments/misure/risultati/MISURE.md (report delle misure, attività 4.2).
 */
import fs from "node:fs";
import path from "node:path";
import { CARTELLA_RISULTATI, fmt, intestazioneData, tabella } from "./comune.ts";
import { misuraGasRevoca } from "./gas-revoca.ts";
import { eseguiScenari } from "./scenari.ts";
import { misuraTempiVerifica } from "./tempi-verifica.ts";

console.log("1/3 Costo in gas della revoca (RNF8)…");
const gas = await misuraGasRevoca();
console.log("2/3 Tempi di verifica (RNF7)…");
const tempi = await misuraTempiVerifica();
console.log("3/3 Scenari dimostrativi (RNF3, revoca, RNF9)…");
const scenari = await eseguiScenari();

const rnf8 = gas.every((r) => r.gasListaInUso < r.gasVoci);
const rnf7 = tempi.p95Ciclo <= 3000;
const rnf3 = scenari.filter((r) => r.scenario.startsWith("RNF3")).every((r) => r.ok);
const revoca = scenari.find((r) => r.scenario === "Credenziale revocata")?.ok ?? false;
const rnf9 = scenari.find((r) => r.scenario.startsWith("RNF9"))?.ok ?? false;
const g1000 = gas.find((r) => r.lotto === 1000)!;

const riepilogo = [
  "# Riepilogo delle misure di MINE",
  "",
  intestazioneData(),
  "",
  tabella(
    ["Requisito", "Criterio", "Risultato", "Esito"],
    [
      ["RNF3", "100% delle presentazioni di emittenti non accreditati rifiutate", scenari.filter((r) => r.scenario.startsWith("RNF3")).map((r) => r.ottenuto).join("; "), rnf3 ? "✔" : "✘"],
      ["RNF7", "95° percentile della verifica completa ≤ 3 s", `${fmt(tempi.p95Ciclo)} ms (solo verifica: ${fmt(tempi.p95Verifica)} ms)`, rnf7 ? "✔" : "✘"],
      ["RNF8", "Revoca con liste di stato più economica di una voce per credenziale", `1.000 revoche su una lista in uso: ${fmt(g1000.gasListaInUso, 0)} gas contro ${fmt(g1000.gasVoci, 0)}`, rnf8 ? "✔" : "✘"],
      ["RNF9", "Verifica senza contattare l'emittente", rnf9 ? "accettata con l'emittente spento" : "rifiutata", rnf9 ? "✔" : "✘"],
      ["RF8", "Credenziale revocata rifiutata", revoca ? "rifiutata dopo la revoca" : "non rifiutata", revoca ? "✔" : "✘"],
    ],
  ),
  "",
  "Dettagli: [gas-revoca.md](gas-revoca.md), [tempi-verifica.md](tempi-verifica.md), [scenari.md](scenari.md).",
  "",
].join("\n");
fs.writeFileSync(path.join(CARTELLA_RISULTATI, "MISURE.md"), riepilogo);
console.log("\n" + riepilogo);
