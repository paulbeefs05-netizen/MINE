/**
 * Funzioni di supporto ai test di integrazione: avviano un sistema completo su
 * una rete di prova dedicata e simulano le azioni dei tre ruoli.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chiaveDemo } from "@mine/common/config";
import type { EsitoVerifica, RichiestaPresentazione } from "@mine/common/tipi";
import { ServizioEmittente } from "@mine/emittente/servizio";
import { avviaSistema, type Sistema } from "../../../scripts/sistema.ts";

export const DATI_PROVA = {
  givenName: "Maria",
  familyName: "Rossi",
  birthDate: "2002-05-14",
  title: "Fondamenti di blockchain e credenziali verificabili",
  learningOutcomes: ["Descrivere una blockchain permissioned", "Verificare credenziali W3C"],
  workload: 3,
  eqfLevel: 6,
  assessment: "Esame scritto con progetto finale",
  participation: "mista",
  qualityAssurance: "Valutazione interna del corso di laurea",
  grade: "28/30",
};

export function sistemaDiProva(portaNodo: number): Promise<Sistema> {
  return avviaSistema({ portaNodo, silenzioso: true, accreditaEmittente: true, compila: true });
}

/** L'emittente della demo rilascia una credenziale e il titolare la salva nel wallet. */
export async function rilasciaESalva(s: Sistema, dati: Record<string, unknown> = DATI_PROVA) {
  const record = await s.emittente.servizio.rilascia(dati, s.wallet.url);
  const offerta = s.wallet.wallet.archivio.offerte().at(-1)!;
  const salvata = await s.wallet.wallet.accettaOfferta(offerta.id);
  return { record, idWallet: salvata.id };
}

/** Il verificatore crea una richiesta di presentazione. */
export async function nuovaRichiesta(s: Sistema, campi = ["title", "workload", "grade"]) {
  const r = await fetch(`${s.verificatore.url}/api/richieste`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ campi, scopo: "Test" }),
  });
  return (await r.json()) as { richiesta: RichiestaPresentazione; request_uri: string };
}

/** Flusso completo: richiesta del verificatore e presentazione dal wallet. */
export async function presenta(s: Sistema, idWallet: string, campi = ["title", "workload", "grade"]): Promise<EsitoVerifica> {
  const { request_uri } = await nuovaRichiesta(s, campi);
  return s.wallet.wallet.presenta(idWallet, request_uri, campi);
}

/** Un emittente esterno (non accreditato o con una chiave diversa) sulla stessa rete. */
export async function emittenteEsterno(s: Sistema, identita: { did: string; nome: string }, indiceAccount: number) {
  return ServizioEmittente.avvia({
    rpcUrl: s.rpcUrl,
    deployment: s.deployment,
    chiaveAccount: chiaveDemo(indiceAccount),
    identita: { ...identita, paese: "IT" },
    cartellaDati: fs.mkdtempSync(path.join(os.tmpdir(), "mine-esterno-")),
  });
}

/** Mette nel wallet una credenziale firmata da un emittente esterno. */
export async function salvaCredenzialeEsterna(s: Sistema, esterno: ServizioEmittente, dati: Record<string, unknown> = DATI_PROVA) {
  const { credenziale } = await esterno.firma(dati, s.wallet.wallet.chiavePubblica);
  const { id } = await s.wallet.wallet.riceviOfferta({ credenziale, emittente: esterno.opzioni.identita.nome });
  return (await s.wallet.wallet.accettaOfferta(id)).id;
}
