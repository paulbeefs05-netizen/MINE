/**
 * Confronto di tempi e dimensioni tra SD-JWT e BBS sulla stessa credenziale
 * (attività 4.3, RF5, terza domanda di ricerca).
 *
 * Per ogni formato misura N volte: firma dell'emittente, presentazione dei
 * soli campi richiesti (titolo, ECTS, voto) e verifica. Il risultato va in
 * experiments/bbs/risultati/confronto-bbs.md.
 */
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { dimensioneCredenzialeBbs, firmaCredenzialeBbs, generaChiaviBbs, verificaFirmaBbs } from "./bbs.ts";
import { CAMPI_MOSTRATI, DATI, INTESTAZIONE } from "./dati.ts";
import { firmaCredenzialeSdJwt, nuovoContestoSdJwt, presentaBbs, presentaSdJwt, serializzaBbs, verificaBbs, verificaSdJwt } from "./presentazioni.ts";

export const CARTELLA_RISULTATI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "risultati");
const N = Number(process.env.RIPETIZIONI ?? 30);

async function cronometra<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const t = performance.now();
  const r = await fn();
  return [r, performance.now() - t];
}

const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const ms = (v: number[]) => mediana(v).toLocaleString("it-IT", { maximumFractionDigits: 2 });

export async function confronta(n = N) {
  const t = { sd: { firma: [] as number[], presenta: [] as number[], verifica: [] as number[] }, bbs: { firma: [] as number[], presenta: [] as number[], verifica: [] as number[] } };
  let dim = { sdCred: 0, sdPres: 0, bbsCred: 0, bbsPres: 0, bbsProva: 0 };
  let tutteValide = true;
  const chiaviBbs = await generaChiaviBbs();
  const ctx = nuovoContestoSdJwt();

  // Riscaldamento: la prima esecuzione carica le librerie e non va misurata.
  await firmaCredenzialeBbs(chiaviBbs, INTESTAZIONE, DATI);
  await firmaCredenzialeSdJwt(ctx, INTESTAZIONE, DATI);

  for (let i = 0; i < n; i++) {
    const nonce = `nonce-${i}`;

    const [credSd, tf1] = await cronometra(() => firmaCredenzialeSdJwt(ctx, INTESTAZIONE, DATI));
    const [presSd, tp1] = await cronometra(() => presentaSdJwt(ctx, credSd, CAMPI_MOSTRATI, nonce));
    const [verSd, tv1] = await cronometra(() => verificaSdJwt(ctx, presSd, nonce));
    t.sd.firma.push(tf1);
    t.sd.presenta.push(tp1);
    t.sd.verifica.push(tv1);

    const [credBbs, tf2] = await cronometra(() => firmaCredenzialeBbs(chiaviBbs, INTESTAZIONE, DATI));
    const [presBbs, tp2] = await cronometra(() => presentaBbs(chiaviBbs.publicKey, credBbs, CAMPI_MOSTRATI, nonce));
    const [verBbs, tv2] = await cronometra(() => verificaBbs(chiaviBbs.publicKey, presBbs, nonce));
    t.bbs.firma.push(tf2);
    t.bbs.presenta.push(tp2);
    t.bbs.verifica.push(tv2);

    tutteValide &&= verSd.valida && verBbs.valida && (await verificaFirmaBbs(chiaviBbs.publicKey, credBbs));
    tutteValide &&= JSON.stringify(Object.keys(verSd.dati).sort()) === JSON.stringify([...CAMPI_MOSTRATI].sort());
    tutteValide &&= JSON.stringify(Object.keys(verBbs.dati).sort()) === JSON.stringify([...CAMPI_MOSTRATI].sort());
    // Controllo negativo: la prova BBS non vale per un altro nonce.
    tutteValide &&= !(await verificaBbs(chiaviBbs.publicKey, presBbs, "altro-nonce")).valida;

    dim = {
      sdCred: Buffer.byteLength(credSd),
      sdPres: Buffer.byteLength(presSd),
      bbsCred: dimensioneCredenzialeBbs(credBbs),
      bbsPres: Buffer.byteLength(serializzaBbs(presBbs)),
      bbsProva: presBbs.prova.length,
    };
  }

  const markdown = [
    "# Confronto tra SD-JWT e BBS",
    "",
    `_Misura eseguita il ${new Date().toLocaleString("it-IT")} su ${process.platform}, Node ${process.version}; ${n} ripetizioni, valori mediani._`,
    "",
    `Stessa credenziale (${Object.keys(DATI).length} campi), stessi campi mostrati: ${CAMPI_MOSTRATI.join(", ")}. SD-JWT con ES256 e Key Binding JWT; BBS con la ciphersuite BLS12-381-SHA-256 (draft IRTF CFRG).`,
    "",
    "## Tempi (ms)",
    "",
    "| Operazione | SD-JWT | BBS |",
    "| --- | --- | --- |",
    `| Firma dell'emittente | ${ms(t.sd.firma)} | ${ms(t.bbs.firma)} |`,
    `| Presentazione del titolare | ${ms(t.sd.presenta)} | ${ms(t.bbs.presenta)} |`,
    `| Verifica | ${ms(t.sd.verifica)} | ${ms(t.bbs.verifica)} |`,
    "",
    "## Dimensioni (byte)",
    "",
    "| Oggetto | SD-JWT | BBS |",
    "| --- | --- | --- |",
    `| Credenziale nel wallet | ${dim.sdCred} | ${dim.bbsCred} |`,
    `| Presentazione inviata al verificatore | ${dim.sdPres} | ${dim.bbsPres} (prova: ${dim.bbsProva}) |`,
    "",
    `Tutte le verifiche hanno dato l'esito atteso: **${tutteValide ? "sì" : "no"}**.`,
    "",
    "Note:",
    "- la presentazione SD-JWT include il Key Binding JWT, che lega la presentazione alla chiave del titolare; la prova BBS di base non ha un legame con il titolare, che richiederebbe estensioni (per esempio le firme cieche o gli pseudonimi del draft CFRG);",
    "- i tempi sono quelli delle librerie JavaScript usate (`@sd-jwt/core` con le primitive di Node e `@digitalbazaar/bbs-signatures` con `@noble/curves`), non di implementazioni ottimizzate.",
    "",
  ].join("\n");
  fs.mkdirSync(CARTELLA_RISULTATI, { recursive: true });
  fs.writeFileSync(path.join(CARTELLA_RISULTATI, "confronto-bbs.md"), markdown);
  fs.writeFileSync(path.join(CARTELLA_RISULTATI, "confronto-bbs.json"), JSON.stringify({ n, tempi: t, dimensioni: dim, tutteValide }, null, 2));
  console.log(markdown);
  return { tempi: t, dimensioni: dim, tutteValide };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await confronta();
