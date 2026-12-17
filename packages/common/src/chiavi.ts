/**
 * Chiavi ES256 (curva P-256) per firmare credenziali e Key Binding JWT (attività 3.3).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { JwkPrivata, JwkPubblica } from "./tipi.ts";

export interface CoppiaChiavi {
  pubblica: JwkPubblica;
  privata: JwkPrivata;
}

export function generaCoppia(): CoppiaChiavi {
  const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const privata = privateKey.export({ format: "jwk" }) as JwkPrivata;
  return { privata, pubblica: soloPubblica(privata) };
}

export function soloPubblica(jwk: JwkPubblica): JwkPubblica {
  return { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y };
}

/** Legge le chiavi da file o le genera alla prima esecuzione. */
export function caricaOCreaChiavi(file: string): CoppiaChiavi {
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8")) as CoppiaChiavi;
  const coppia = generaCoppia();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(coppia, null, 2), { mode: 0o600 });
  return coppia;
}

/** Firmatore ES256 nel formato richiesto da JOSE (r||s, base64url). */
export function firmatore(privata: JwkPrivata) {
  const chiave = crypto.createPrivateKey({ key: privata, format: "jwk" });
  return (dati: string): string =>
    crypto.sign("sha256", Buffer.from(dati), { key: chiave, dsaEncoding: "ieee-p1363" }).toString("base64url");
}

export function verificaFirma(pubblica: JwkPubblica, dati: string, firma: string): boolean {
  try {
    const chiave = crypto.createPublicKey({ key: soloPubblica(pubblica), format: "jwk" });
    return crypto.verify("sha256", Buffer.from(dati), { key: chiave, dsaEncoding: "ieee-p1363" }, Buffer.from(firma, "base64url"));
  } catch {
    return false;
  }
}

/** Impronta della chiave secondo la RFC 7638, per confrontare due JWK. */
export function impronta(jwk: JwkPubblica): string {
  const canonico = JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });
  return crypto.createHash("sha256").update(canonico).digest("base64url");
}
