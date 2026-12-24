/**
 * Collegabilità delle presentazioni (attività 4.3, terza domanda di ricerca).
 *
 * Il titolare presenta la stessa credenziale a K verificatori diversi,
 * mostrando gli stessi campi. Per ogni formato cerchiamo i valori che si
 * ripetono identici in tutte le presentazioni oltre ai dati mostrati: sono gli
 * elementi con cui verificatori diversi possono capire che si tratta della stessa
 * credenziale (e quindi della stessa persona).
 *
 * Tre casi:
 *  - SD-JWT;
 *  - BBS con il riferimento alla lista di stato nell'intestazione, come servirebbe
 *    per controllare la revoca;
 *  - BBS senza riferimento alla lista di stato.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodifica } from "@mine/common/sdjwt";
import { impronta } from "@mine/common/chiavi";
import { firmaCredenzialeBbs, generaChiaviBbs } from "./bbs.ts";
import { CARTELLA_RISULTATI } from "./confronto.ts";
import { CAMPI_MOSTRATI, DATI, INTESTAZIONE } from "./dati.ts";
import { firmaCredenzialeSdJwt, nuovoContestoSdJwt, presentaBbs, presentaSdJwt, verificaBbs, verificaSdJwt } from "./presentazioni.ts";

const K = Number(process.env.VERIFICATORI ?? 10);

/** Elementi osservabili da un verificatore, esclusi i valori dei campi mostrati. */
type Osservazione = Record<string, string>;

async function osservaSdJwt(presentazione: string): Promise<Osservazione> {
  const [jwt, ...resto] = presentazione.split("~");
  const divulgazioni = resto.slice(0, -1);
  const { dati } = await decodifica(presentazione);
  return {
    "firma dell'emittente": jwt.split(".")[2],
    "impronte delle divulgazioni (_sd)": crypto.createHash("sha256").update(jwt.split(".")[1]).digest("hex"),
    "sali delle divulgazioni": divulgazioni.map((d) => JSON.parse(Buffer.from(d, "base64url").toString())[0]).sort().join(","),
    "chiave del titolare (cnf)": impronta(dati.cnf.jwk),
    "posizione nella lista di stato": dati.credentialStatus.statusListIndex,
  };
}

function osservaBbs(p: { prova: Uint8Array; intestazione: { credentialStatus?: { statusListIndex: string } } }): Osservazione {
  const o: Osservazione = { "prova BBS": Buffer.from(p.prova).toString("hex") };
  if (p.intestazione.credentialStatus) o["posizione nella lista di stato"] = p.intestazione.credentialStatus.statusListIndex;
  return o;
}

/** Restituisce gli elementi uguali in tutte le osservazioni. */
function ripetuti(osservazioni: Osservazione[]): string[] {
  const chiavi = Object.keys(osservazioni[0]);
  return chiavi.filter((k) => osservazioni.every((o) => o[k] === osservazioni[0][k]));
}

export async function analizzaCollegabilita(k = K) {
  // SD-JWT
  const ctx = nuovoContestoSdJwt();
  const credSd = await firmaCredenzialeSdJwt(ctx, INTESTAZIONE, DATI);
  const osservazioniSd: Osservazione[] = [];
  for (let i = 0; i < k; i++) {
    const nonce = `verificatore-${i}`;
    const p = await presentaSdJwt(ctx, credSd, CAMPI_MOSTRATI, nonce, `https://verificatore-${i}.example`);
    if (!(await verificaSdJwt(ctx, p, nonce)).valida) throw new Error("Presentazione SD-JWT non valida");
    osservazioniSd.push(await osservaSdJwt(p));
  }

  // BBS con e senza lista di stato
  const chiavi = await generaChiaviBbs();
  const risultatiBbs: Record<string, Osservazione[]> = {};
  for (const [nome, intestazione] of [
    ["BBS con lista di stato", INTESTAZIONE],
    ["BBS senza lista di stato", { ...INTESTAZIONE, credentialStatus: undefined }],
  ] as const) {
    const cred = await firmaCredenzialeBbs(chiavi, intestazione, DATI);
    risultatiBbs[nome] = [];
    for (let i = 0; i < k; i++) {
      const nonce = `verificatore-${i}`;
      const p = await presentaBbs(chiavi.publicKey, cred, CAMPI_MOSTRATI, nonce);
      if (!(await verificaBbs(chiavi.publicKey, p, nonce)).valida) throw new Error("Prova BBS non valida");
      risultatiBbs[nome].push(osservaBbs(p));
    }
  }

  const casi = [
    { nome: "SD-JWT", osservazioni: osservazioniSd },
    ...Object.entries(risultatiBbs).map(([nome, osservazioni]) => ({ nome, osservazioni })),
  ];
  const righe = casi.map((c) => {
    const r = ripetuti(c.osservazioni);
    return { caso: c.nome, elementi: Object.keys(c.osservazioni[0]), ripetuti: r, collegabili: r.length > 0 };
  });

  const markdown = [
    "# Collegabilità delle presentazioni",
    "",
    `_Analisi eseguita il ${new Date().toLocaleString("it-IT")}; ${k} presentazioni della stessa credenziale a ${k} verificatori diversi, con gli stessi campi mostrati (${CAMPI_MOSTRATI.join(", ")})._`,
    "",
    "Per ogni formato sono elencati i valori, diversi dai dati mostrati, che risultano identici in tutte le presentazioni: verificatori che si scambiano le presentazioni possono usarli per collegarle.",
    "",
    "| Formato | Valori osservati dal verificatore | Valori identici in tutte le presentazioni | Collegabili |",
    "| --- | --- | --- | --- |",
    ...righe.map((r) => `| ${r.caso} | ${r.elementi.join("; ")} | ${r.ripetuti.length ? r.ripetuti.join("; ") : "nessuno"} | ${r.collegabili ? "sì" : "no"} |`),
    "",
    "Lettura dei risultati:",
    "- in SD-JWT la firma dell'emittente, le impronte e i sali sono gli stessi a ogni presentazione: le presentazioni sono sempre collegabili, a meno di rilasciare al titolare più copie della credenziale da usare una volta sola;",
    "- BBS genera una prova diversa a ogni presentazione, quindi senza altri riferimenti le presentazioni non sono collegabili;",
    "- se però il verificatore deve controllare la revoca con la lista di stato, la posizione della credenziale nella lista è la stessa a ogni presentazione e rende di nuovo collegabili presentazioni diverse. Per questo nel prototipo BBS resta un esperimento separato e non entra nel flusso con la lista di stato.",
    "",
  ].join("\n");
  fs.mkdirSync(CARTELLA_RISULTATI, { recursive: true });
  fs.writeFileSync(path.join(CARTELLA_RISULTATI, "collegabilita.md"), markdown);
  fs.writeFileSync(path.join(CARTELLA_RISULTATI, "collegabilita.json"), JSON.stringify(righe, null, 2));
  console.log(markdown);
  return righe;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await analizzaCollegabilita();
