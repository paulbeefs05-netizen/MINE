/**
 * Test della credenziale SD-JWT senza catena (attività 4.1): RF4, RF10, RNF15.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { firmatore, generaCoppia, impronta, verificaFirma } from "@mine/common/chiavi";
import { CONTESTI, costruisciPayload, frameDivulgazione, framePresentazione, normalizzaDati, validaDati } from "@mine/common/credenziale";
import { decodifica, istanzaSdJwt, TIPO_CREDENZIALE } from "@mine/common/sdjwt";

const emittente = generaCoppia();
const titolare = generaCoppia();
const DATI = normalizzaDati({
  givenName: "Maria",
  familyName: "Rossi",
  birthDate: "2002-05-14",
  title: "Fondamenti di blockchain",
  learningOutcomes: "Primo risultato\nSecondo risultato",
  workload: "3",
  eqfLevel: "6",
  assessment: "Esame scritto",
  participation: "online",
  qualityAssurance: "Valutazione interna",
  grade: "28/30",
});
const URI = "eip155:31337:0x5fbdb2315678afecb367f032d93f642f64180aa3/status-lists/1";

async function rilascia() {
  const payload = costruisciPayload({
    emittente: { did: "did:web:universita.example", nome: "Università", paese: "IT" },
    dati: DATI,
    stato: { uriLista: URI, indice: 42 },
    chiaveTitolare: titolare.pubblica,
  });
  const sd = istanzaSdJwt({ signer: firmatore(emittente.privata) });
  return sd.issue(payload, frameDivulgazione(DATI), { header: { typ: TIPO_CREDENZIALE, jwk: emittente.pubblica } });
}

async function presenta(credenziale: string, campi: string[], nonce = "n-1", aud = "http://verificatore") {
  const sd = istanzaSdJwt({ kbSigner: firmatore(titolare.privata) });
  return sd.present(credenziale, framePresentazione(campi), { kb: { payload: { aud, nonce, iat: Math.floor(Date.now() / 1000) } } });
}

function verificatore() {
  return istanzaSdJwt({
    verifier: (d, s) => verificaFirma(emittente.pubblica, d, s),
    kbVerifier: (d, s, p) => verificaFirma((p as { cnf: { jwk: typeof titolare.pubblica } }).cnf.jwk, d, s),
  });
}

describe("Modello della micro-credenziale (RF4)", () => {
  it("i dati di esempio contengono tutti gli elementi obbligatori", () => {
    assert.deepEqual(validaDati(DATI), []);
  });

  it("segnala gli elementi obbligatori mancanti e i valori non validi", () => {
    const errori = validaDati({ ...DATI, title: "", workload: -1, participation: "a distanza" as never, birthDate: "14/05/2002" });
    assert.equal(errori.length, 4);
    assert.ok(errori.some((e) => e.includes("Titolo")));
  });

  it("il payload segue il W3C VC Data Model 2.0 e la Bitstring Status List (RNF15)", async () => {
    const { intestazione, dati } = await decodifica(await rilascia());
    assert.equal(intestazione.typ, TIPO_CREDENZIALE);
    assert.equal(intestazione.alg, "ES256");
    assert.deepEqual(dati["@context"], CONTESTI);
    assert.deepEqual(dati.type, ["VerifiableCredential", "MicroCredential"]);
    assert.equal(dati.credentialStatus.type, "BitstringStatusListEntry");
    assert.equal(dati.credentialStatus.statusPurpose, "revocation");
    assert.equal(dati.credentialStatus.statusListIndex, "42");
    assert.equal(dati.credentialStatus.statusListCredential, URI);
    assert.equal(impronta(dati.cnf.jwk), impronta(titolare.pubblica));
  });

  it("tutti i campi del soggetto sono divulgabili in modo selettivo", async () => {
    const { divulgabili } = await decodifica(await rilascia());
    for (const k of Object.keys(DATI)) assert.ok(divulgabili.includes(`credentialSubject.${k}`), k);
  });

  it("i dati del titolare non compaiono in chiaro nel JWT firmato", async () => {
    const credenziale = await rilascia();
    const jwt = credenziale.split("~")[0];
    const payload = Buffer.from(jwt.split(".")[1], "base64url").toString();
    for (const v of ["Maria", "Rossi", "2002-05-14", "28/30"]) assert.ok(!payload.includes(v), v);
  });
});

describe("Divulgazione selettiva (RF10)", () => {
  it("la presentazione contiene solo i campi scelti", async () => {
    const pres = await presenta(await rilascia(), ["title", "grade"]);
    const r = await verificatore().verify(pres, { keyBindingNonce: "n-1", expectedKeyBindingAudience: "http://verificatore" });
    assert.deepEqual(Object.keys(r.payload.credentialSubject).sort(), ["grade", "title"]);
    assert.ok(r.kb, "manca il Key Binding JWT");
  });

  it("i valori non scelti non sono presenti nella presentazione", async () => {
    const pres = await presenta(await rilascia(), ["title"]);
    const testo = pres
      .split("~")
      .slice(1, -1)
      .map((d) => Buffer.from(d, "base64url").toString())
      .join(" ");
    assert.ok(testo.includes("Fondamenti di blockchain"));
    for (const v of ["Maria", "Rossi", "28/30"]) assert.ok(!testo.includes(v), v);
  });

  it("una divulgazione alterata viene rifiutata", async () => {
    const pres = await presenta(await rilascia(), ["grade"]);
    const parti = pres.split("~");
    const disclosure = JSON.parse(Buffer.from(parti[1], "base64url").toString());
    disclosure[2] = "30/30";
    parti[1] = Buffer.from(JSON.stringify(disclosure)).toString("base64url");
    await assert.rejects(verificatore().verify(parti.join("~"), { keyBindingNonce: "n-1" }));
  });

  it("una firma di un'altra chiave viene rifiutata", async () => {
    const altro = generaCoppia();
    const pres = await presenta(await rilascia(), ["title"]);
    const sd = istanzaSdJwt({ verifier: (d, s) => verificaFirma(altro.pubblica, d, s), kbVerifier: () => true });
    await assert.rejects(sd.verify(pres));
  });

  it("il Key Binding JWT lega la presentazione a nonce e verificatore", async () => {
    const pres = await presenta(await rilascia(), ["title"], "n-1", "http://verificatore");
    await assert.rejects(verificatore().verify(pres, { keyBindingNonce: "n-2" }));
    await assert.rejects(verificatore().verify(pres, { keyBindingNonce: "n-1", expectedKeyBindingAudience: "http://altro" }));
  });

  it("chi non possiede la chiave del titolare non può presentare", async () => {
    const ladro = generaCoppia();
    const sd = istanzaSdJwt({ kbSigner: firmatore(ladro.privata) });
    const pres = await sd.present(await rilascia(), framePresentazione(["title"]), {
      kb: { payload: { aud: "http://verificatore", nonce: "n-1", iat: Math.floor(Date.now() / 1000) } },
    });
    await assert.rejects(verificatore().verify(pres, { keyBindingNonce: "n-1" }));
  });
});
