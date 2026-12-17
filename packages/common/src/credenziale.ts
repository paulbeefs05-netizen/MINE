/**
 * Costruzione della micro-credenziale secondo il W3C VC Data Model 2.0 e
 * l'Allegato I della Raccomandazione del Consiglio del 16 giugno 2022 (attività 3.3, RF4, RNF15).
 */
import { CAMPI, type DatiMicroCredenziale, type JwkPubblica, type PayloadCredenziale } from "./tipi.ts";

export const CONTESTI = [
  "https://www.w3.org/ns/credentials/v2",
  "https://mine.example/contexts/microcredential/v1",
];

export interface ParametriCredenziale {
  emittente: { did: string; nome: string; paese: string };
  dati: DatiMicroCredenziale;
  stato: { uriLista: string; indice: number };
  chiaveTitolare: JwkPubblica;
  ora?: Date;
}

/** Controlla che ci siano tutti gli elementi obbligatori. Restituisce gli errori trovati. */
export function validaDati(d: Partial<DatiMicroCredenziale>): string[] {
  const errori: string[] = [];
  for (const c of CAMPI) {
    const v = d[c.chiave];
    const vuoto = v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    if (c.obbligatorio && vuoto) errori.push(`Manca il campo obbligatorio "${c.etichetta}"`);
  }
  if (d.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(d.birthDate)) errori.push("La data di nascita deve avere il formato AAAA-MM-GG");
  if (d.workload !== undefined && (!Number.isFinite(Number(d.workload)) || Number(d.workload) <= 0)) {
    errori.push("Il carico di lavoro deve essere un numero di crediti ECTS maggiore di zero");
  }
  if (d.eqfLevel !== undefined && (Number(d.eqfLevel) < 1 || Number(d.eqfLevel) > 8)) {
    errori.push("Il livello EQF deve essere compreso tra 1 e 8");
  }
  if (d.participation && !["in presenza", "online", "mista"].includes(d.participation)) {
    errori.push('La forma di partecipazione deve essere "in presenza", "online" o "mista"');
  }
  return errori;
}

/** Normalizza i dati del modulo: numeri, elenchi e campi facoltativi vuoti. */
export function normalizzaDati(d: Record<string, unknown>): DatiMicroCredenziale {
  const risultati = Array.isArray(d.learningOutcomes)
    ? (d.learningOutcomes as string[])
    : String(d.learningOutcomes ?? "")
        .split("\n")
        .map((r) => r.trim())
        .filter(Boolean);
  const out: Record<string, unknown> = {
    givenName: String(d.givenName ?? "").trim(),
    familyName: String(d.familyName ?? "").trim(),
    birthDate: String(d.birthDate ?? "").trim(),
    title: String(d.title ?? "").trim(),
    learningOutcomes: risultati,
    workload: d.workload === "" || d.workload === undefined ? undefined : Number(d.workload),
    assessment: String(d.assessment ?? "").trim(),
    participation: String(d.participation ?? "").trim(),
    qualityAssurance: String(d.qualityAssurance ?? "").trim(),
  };
  if (d.eqfLevel !== undefined && d.eqfLevel !== "") out.eqfLevel = Number(d.eqfLevel);
  if (d.grade !== undefined && String(d.grade).trim() !== "") out.grade = String(d.grade).trim();
  return out as unknown as DatiMicroCredenziale;
}

/** Costruisce il payload da firmare. */
export function costruisciPayload(p: ParametriCredenziale): PayloadCredenziale {
  const ora = p.ora ?? new Date();
  return {
    "@context": CONTESTI,
    type: ["VerifiableCredential", "MicroCredential"],
    issuer: { id: p.emittente.did, name: p.emittente.nome, country: p.emittente.paese },
    validFrom: ora.toISOString(),
    credentialSubject: { ...p.dati },
    credentialStatus: {
      id: `${p.stato.uriLista}#${p.stato.indice}`,
      type: "BitstringStatusListEntry",
      statusPurpose: "revocation",
      statusListIndex: String(p.stato.indice),
      statusListCredential: p.stato.uriLista,
    },
    iss: p.emittente.did,
    iat: Math.floor(ora.getTime() / 1000),
    cnf: { jwk: p.chiaveTitolare },
  };
}

/**
 * Indica quali campi sono divulgabili in modo selettivo: tutti quelli del
 * soggetto. Emittente, data, stato e chiave del titolare restano sempre visibili,
 * perché servono alla verifica.
 */
export function frameDivulgazione(dati: DatiMicroCredenziale) {
  return {
    credentialSubject: {
      _sd: Object.keys(dati).filter((k) => (dati as unknown as Record<string, unknown>)[k] !== undefined),
    },
  } as never;
}

/** Frame di presentazione: i soli campi scelti dal titolare (RF10). */
export function framePresentazione(campi: string[]) {
  return { credentialSubject: Object.fromEntries(campi.map((c) => [c, true])) } as never;
}
