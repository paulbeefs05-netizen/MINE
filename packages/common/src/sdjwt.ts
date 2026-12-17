/**
 * Configurazione della libreria SD-JWT usata da emittente, wallet e verificatore (attività 3.3).
 */
import crypto from "node:crypto";
import { SdJwtInstance, type SdJwtConfig, type Hasher } from "@sd-jwt/core";
import type { PayloadCredenziale } from "./tipi.ts";

export const TIPO_CREDENZIALE = "vc+sd-jwt";

export const hasher: Hasher = (dati, alg) => {
  if (alg.toLowerCase() !== "sha-256") throw new Error(`Algoritmo di hash non supportato: ${alg}`);
  const buf = typeof dati === "string" ? Buffer.from(dati) : Buffer.from(new Uint8Array(dati));
  return new Uint8Array(crypto.createHash("sha256").update(buf).digest());
};

export const generaSale = (lunghezza: number): string => crypto.randomBytes(lunghezza).toString("base64url");

export function istanzaSdJwt(opzioni: Partial<SdJwtConfig> = {}) {
  return new SdJwtInstance<PayloadCredenziale>({
    hasher,
    hashAlg: "sha-256",
    saltGenerator: generaSale,
    signAlg: "ES256",
    kbSignAlg: "ES256",
    ...opzioni,
  });
}

/**
 * Legge intestazione e dati di una credenziale o presentazione SD-JWT senza
 * verificarla: serve al wallet per mostrare il contenuto e al verificatore per
 * sapere quale emittente controllare.
 */
export async function decodifica(sdJwt: string) {
  const sd = istanzaSdJwt();
  const decodificato = await sd.decode(sdJwt);
  const intestazione = (decodificato.jwt?.header ?? {}) as Record<string, unknown>;
  const dati = (await sd.getClaims(sdJwt)) as PayloadCredenziale;
  const divulgabili = await sd.presentableKeys(sdJwt);
  return { intestazione, dati, divulgabili, kb: decodificato.kbJwt?.payload };
}
