/**
 * Presentazione e verifica della stessa credenziale con BBS e con SD-JWT
 * (attività 4.3). Le due funzioni hanno la stessa forma, così il confronto
 * misura le stesse operazioni sugli stessi dati.
 */
import * as bbs from "@digitalbazaar/bbs-signatures";
import { firmatore, generaCoppia, verificaFirma, type CoppiaChiavi } from "@mine/common/chiavi";
import { costruisciPayload, frameDivulgazione, framePresentazione } from "@mine/common/credenziale";
import { istanzaSdJwt, TIPO_CREDENZIALE } from "@mine/common/sdjwt";
import type { DatiMicroCredenziale, PayloadCredenziale } from "@mine/common/tipi";
import { codificaIntestazione, decodificaCampo, SUITE, type CredenzialeBbs, type IntestazioneBbs } from "./bbs.ts";

const codifica = new TextEncoder();

// ------------------------------------------------------------------ BBS

export interface PresentazioneBbs {
  intestazione: IntestazioneBbs;
  indici: number[];
  messaggiMostrati: Uint8Array[];
  prova: Uint8Array;
  /** Lega la prova alla richiesta, come il nonce del Key Binding JWT */
  presentationHeader: Uint8Array;
}

/** Il titolare deriva una prova che mostra solo i campi scelti. */
export async function presentaBbs(publicKey: Uint8Array, c: CredenzialeBbs, campi: string[], nonce: string): Promise<PresentazioneBbs> {
  const indici = campi.map((k) => c.campi.indexOf(k)).filter((i) => i >= 0).sort((a, b) => a - b);
  const presentationHeader = codifica.encode(nonce);
  const prova = await bbs.deriveProof({
    publicKey,
    signature: c.firma,
    header: codificaIntestazione(c.intestazione),
    messages: c.messaggi,
    presentationHeader,
    disclosedMessageIndexes: indici,
    ciphersuite: SUITE,
  });
  return { intestazione: c.intestazione, indici, messaggiMostrati: indici.map((i) => c.messaggi[i]), prova, presentationHeader };
}

/** Il verificatore controlla la prova e legge i campi mostrati. */
export async function verificaBbs(publicKey: Uint8Array, p: PresentazioneBbs, nonce: string) {
  const valida = await bbs.verifyProof({
    publicKey,
    proof: p.prova,
    header: codificaIntestazione(p.intestazione),
    presentationHeader: codifica.encode(nonce),
    disclosedMessages: p.messaggiMostrati,
    disclosedMessageIndexes: p.indici,
    ciphersuite: SUITE,
  });
  return { valida, dati: Object.fromEntries(p.messaggiMostrati.map(decodificaCampo)) };
}

/** Dimensione in byte della presentazione BBS serializzata in JSON (base64url per i byte). */
export function serializzaBbs(p: PresentazioneBbs): string {
  const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64url");
  return JSON.stringify({
    header: p.intestazione,
    indexes: p.indici,
    messages: p.messaggiMostrati.map(b64),
    proof: b64(p.prova),
    ph: b64(p.presentationHeader),
  });
}

// ------------------------------------------------------------------ SD-JWT

export interface ContestoSdJwt {
  emittente: CoppiaChiavi;
  titolare: CoppiaChiavi;
}

export function nuovoContestoSdJwt(): ContestoSdJwt {
  return { emittente: generaCoppia(), titolare: generaCoppia() };
}

export async function firmaCredenzialeSdJwt(ctx: ContestoSdJwt, intestazione: IntestazioneBbs, dati: DatiMicroCredenziale) {
  const payload = costruisciPayload({
    emittente: { did: intestazione.issuer.id, nome: intestazione.issuer.name, paese: intestazione.issuer.country },
    dati,
    stato: {
      uriLista: intestazione.credentialStatus?.statusListCredential ?? "eip155:31337:0x0000000000000000000000000000000000000000/status-lists/1",
      indice: Number(intestazione.credentialStatus?.statusListIndex ?? 0),
    },
    chiaveTitolare: ctx.titolare.pubblica,
    ora: new Date(intestazione.validFrom),
  });
  const sd = istanzaSdJwt({ signer: firmatore(ctx.emittente.privata) });
  return sd.issue(payload, frameDivulgazione(dati), { header: { typ: TIPO_CREDENZIALE, jwk: ctx.emittente.pubblica } });
}

export async function presentaSdJwt(ctx: ContestoSdJwt, credenziale: string, campi: string[], nonce: string, aud = "verificatore") {
  const sd = istanzaSdJwt({ kbSigner: firmatore(ctx.titolare.privata) });
  return sd.present(credenziale, framePresentazione(campi), { kb: { payload: { aud, nonce, iat: Math.floor(Date.now() / 1000) } } });
}

export async function verificaSdJwt(ctx: ContestoSdJwt, presentazione: string, nonce: string) {
  const sd = istanzaSdJwt({
    verifier: (d, s) => verificaFirma(ctx.emittente.pubblica, d, s),
    kbVerifier: (d, s, p) => verificaFirma((p as PayloadCredenziale).cnf.jwk, d, s),
  });
  try {
    const r = await sd.verify(presentazione, { keyBindingNonce: nonce });
    return { valida: true, dati: r.payload.credentialSubject as Record<string, unknown> };
  } catch {
    return { valida: false, dati: {} };
  }
}
