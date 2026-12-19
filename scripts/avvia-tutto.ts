/**
 * npm run avvia: avvia rete di prova, contratti e i quattro componenti sulle
 * porte predefinite, con l'emittente della demo già accreditato.
 *
 *   npm run avvia                 dati in apps/<componente>/data
 *   npm run avvia -- --nuovo      cancella i dati delle esecuzioni precedenti
 *   npm run avvia -- --senza-accreditamento   l'emittente va accreditato dalla pagina dell'ente
 */
import fs from "node:fs";
import path from "node:path";
import { FILE_DEPLOY, PORTE, RADICE } from "@mine/common/config";
import { avviaSistema } from "./sistema.ts";

const argomenti = new Set(process.argv.slice(2));
const cartellaDati = path.join(RADICE, "apps", ".dati-demo");
// La rete locale riparte vuota a ogni avvio: i dati vecchi (liste, credenziali) non avrebbero più senso.
if (argomenti.has("--nuovo") || fs.existsSync(cartellaDati)) fs.rmSync(cartellaDati, { recursive: true, force: true });

const s = await avviaSistema({
  porte: PORTE,
  cartellaDati,
  accreditaEmittente: !argomenti.has("--senza-accreditamento"),
  fileDeploy: FILE_DEPLOY,
  compila: !argomenti.has("--senza-compilazione"),
});

console.log(`
MINE è pronto. Apri nel browser:
  Ente di accreditamento  ${s.ente.url}
  Emittente               ${s.emittente.url}
  Wallet del titolare     ${s.wallet.url}
  Verificatore            ${s.verificatore.url}
Rete di prova: ${s.rpcUrl}   (Ctrl+C per fermare tutto)
`);

const ferma = async () => {
  console.log("\nArresto in corso…");
  await s.ferma();
  process.exit(0);
};
process.on("SIGINT", ferma);
process.on("SIGTERM", ferma);
