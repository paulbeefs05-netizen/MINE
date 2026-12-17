/**
 * Firma BBS di una micro-credenziale (attività 4.3, RF5).
 *
 * Con BBS l'emittente firma un elenco di messaggi: ogni campo della credenziale
 * diventa un messaggio, e il titolare potrà poi mostrare solo alcuni messaggi con
 * una prova a conoscenza zero diversa a ogni presentazione. I dati sempre
 * visibili (emittente, data, lista di stato) vanno nell'intestazione firmata.
 *
 * Si usa la ciphersuite BLS12-381-SHA-256 del draft IRTF CFRG BBS Signatures.
 */
import * as bbs from "@digitalbazaar/bbs-signatures";
import type { DatiMicroCredenziale } from "@mine/common/tipi";

export const SUITE = bbs.CIPHERSUITES.BLS12381_SHA256;
const codifica = new TextEncoder();

export interface ChiaviBbs {
  secretKey: Uint8Array;
  publicKey: Uint8Array;
}

/** Dati sempre visibili della credenziale, firmati come intestazione. */
export interface IntestazioneBbs {
  issuer: { id: string; name: string; country: string };
  validFrom: string;
  type: string[];
  credentialStatus?: { statusListCredential: string; statusListIndex: string };
}

export interface CredenzialeBbs {
  intestazione: IntestazioneBbs;
  /** Nome del campo di ciascun messaggio, nello stesso ordine dei messaggi */
  campi: string[];
  messaggi: Uint8Array[];
  firma: Uint8Array;
}

export function generaChiaviBbs(): Promise<ChiaviBbs> {
  return bbs.generateKeyPair({ ciphersuite: SUITE });
}

/** Un messaggio per campo: "chiave=valore in JSON", così il verificatore sa a che campo si riferisce. */
export function codificaCampo(chiave: string, valore: unknown): Uint8Array {
  return codifica.encode(`${chiave}=${JSON.stringify(valore)}`);
}

export function decodificaCampo(messaggio: Uint8Array): [string, unknown] {
  const testo = new TextDecoder().decode(messaggio);
  const i = testo.indexOf("=");
  return [testo.slice(0, i), JSON.parse(testo.slice(i + 1))];
}

export function messaggiDaDati(dati: DatiMicroCredenziale) {
  const campi = Object.keys(dati).filter((k) => (dati as unknown as Record<string, unknown>)[k] !== undefined);
  const messaggi = campi.map((k) => codificaCampo(k, (dati as unknown as Record<string, unknown>)[k]));
  return { campi, messaggi };
}

export function codificaIntestazione(i: IntestazioneBbs): Uint8Array {
  return codifica.encode(JSON.stringify(i));
}

/** L'emittente firma la credenziale con BBS. */
export async function firmaCredenzialeBbs(chiavi: ChiaviBbs, intestazione: IntestazioneBbs, dati: DatiMicroCredenziale): Promise<CredenzialeBbs> {
  const { campi, messaggi } = messaggiDaDati(dati);
  const firma = await bbs.sign({
    secretKey: chiavi.secretKey,
    publicKey: chiavi.publicKey,
    header: codificaIntestazione(intestazione),
    messages: messaggi,
    ciphersuite: SUITE,
  });
  return { intestazione, campi, messaggi, firma };
}

/** Controllo della firma completa (lo fa il wallet quando riceve la credenziale). */
export function verificaFirmaBbs(publicKey: Uint8Array, c: CredenzialeBbs): Promise<boolean> {
  return bbs.verifySignature({
    publicKey,
    signature: c.firma,
    header: codificaIntestazione(c.intestazione),
    messages: c.messaggi,
    ciphersuite: SUITE,
  });
}

/** Dimensione in byte della credenziale come la conserverebbe il wallet. */
export function dimensioneCredenzialeBbs(c: CredenzialeBbs): number {
  return codificaIntestazione(c.intestazione).length + c.messaggi.reduce((n, m) => n + m.length, 0) + c.firma.length;
}
