/**
 * Test della verifica con i tre controlli su una rete di prova (attività 4.1):
 * RF12, RF13, RF14, RF15, RNF3, RNF9.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { EMITTENTE_DEMO } from "@mine/common/config";
import type { Sistema } from "../../../scripts/sistema.ts";
import { emittenteEsterno, nuovaRichiesta, presenta, rilasciaESalva, salvaCredenzialeEsterna, sistemaDiProva } from "./aiuti.ts";

let s: Sistema;

describe("Verifica di una presentazione (RF13)", () => {
  before(async () => {
    s = await sistemaDiProva(8611);
  });
  after(async () => {
    await s?.ferma();
  });

  it("accetta una credenziale valida e mostra solo i dati scelti (RF14, RF15)", async () => {
    const { idWallet } = await rilasciaESalva(s);
    const e = await presenta(s, idWallet, ["title", "grade"]);
    assert.equal(e.accettata, true, e.motivo);
    assert.equal(e.controlli.firma.superato, true);
    assert.equal(e.controlli.accreditamento.superato, true);
    assert.equal(e.controlli.stato.superato, true);
    assert.deepEqual(e.datiPresentati, { title: "Fondamenti di blockchain e credenziali verificabili", grade: "28/30" });
    assert.equal(e.emittente?.did, EMITTENTE_DEMO.did);
  });

  it("segnala i campi richiesti che il titolare non ha mostrato", async () => {
    const { idWallet } = await rilasciaESalva(s);
    const { request_uri } = await nuovaRichiesta(s, ["title", "grade"]);
    const e = await s.wallet.wallet.presenta(idWallet, request_uri, ["title"]);
    assert.equal(e.accettata, true);
    assert.deepEqual(e.campiMancanti, ["grade"]);
  });

  it("rifiuta una credenziale revocata dall'emittente (RF8)", async () => {
    const { record, idWallet } = await rilasciaESalva(s);
    await s.emittente.servizio.revoca(record.id);
    const e = await presenta(s, idWallet);
    assert.equal(e.accettata, false);
    assert.equal(e.controlli.firma.superato, true);
    assert.equal(e.controlli.accreditamento.superato, true);
    assert.equal(e.controlli.stato.superato, false);
    assert.match(e.motivo ?? "", /revocata/);
  });

  it("la revoca di una credenziale non tocca le altre", async () => {
    const a = await rilasciaESalva(s);
    const b = await rilasciaESalva(s);
    await s.emittente.servizio.revoca(a.record.id);
    assert.equal((await presenta(s, b.idWallet)).accettata, true);
  });

  it("RNF3: rifiuta un emittente non accreditato che imita il nome di uno reale", async () => {
    const falso = await emittenteEsterno(s, { did: "did:web:universita-demo.example.it", nome: EMITTENTE_DEMO.nome }, 3);
    const id = await salvaCredenzialeEsterna(s, falso);
    const e = await presenta(s, id);
    assert.equal(e.accettata, false);
    assert.equal(e.controlli.firma.superato, true, "la firma è valida: è la fiducia che manca");
    assert.equal(e.controlli.accreditamento.superato, false);
    assert.match(e.controlli.accreditamento.dettaglio, /non è presente nel registro/);
  });

  it("RNF3: rifiuta chi usa il DID di un emittente accreditato con un'altra chiave", async () => {
    const falso = await emittenteEsterno(s, { did: EMITTENTE_DEMO.did, nome: EMITTENTE_DEMO.nome }, 4);
    const id = await salvaCredenzialeEsterna(s, falso);
    const e = await presenta(s, id);
    assert.equal(e.accettata, false);
    assert.equal(e.controlli.accreditamento.superato, false);
    assert.match(e.controlli.accreditamento.dettaglio, /chiave registrata/);
    assert.equal(e.controlli.stato.superato, false, "la lista di stato non appartiene all'emittente accreditato");
  });

  it("rifiuta una presentazione inviata a una richiesta diversa (nonce)", async () => {
    const { idWallet } = await rilasciaESalva(s);
    const prima = await nuovaRichiesta(s);
    const seconda = await nuovaRichiesta(s);
    const pres = await s.wallet.wallet.creaPresentazione(idWallet, ["title"], prima.richiesta);
    const r = await fetch(seconda.richiesta.response_uri, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ presentazione: pres }),
    });
    const e = await r.json();
    assert.equal(e.accettata, false);
    assert.equal(e.controlli.firma.superato, false);
    assert.match(e.controlli.firma.dettaglio, /nonce/);
  });

  it("una richiesta accetta una sola presentazione", async () => {
    const { idWallet } = await rilasciaESalva(s);
    const { richiesta, request_uri } = await nuovaRichiesta(s);
    await s.wallet.wallet.presenta(idWallet, request_uri, ["title"]);
    const pres = await s.wallet.wallet.creaPresentazione(idWallet, ["title"], richiesta);
    const r = await fetch(richiesta.response_uri, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ presentazione: pres }),
    });
    assert.equal(r.status, 409);
  });

  it("di due presentazioni arrivate insieme viene verificata solo la prima (prenota)", async () => {
    const { idWallet } = await rilasciaESalva(s);
    const { richiesta } = await nuovaRichiesta(s);
    const pres = await s.wallet.wallet.creaPresentazione(idWallet, ["title"], richiesta);
    const invia = () =>
      fetch(richiesta.response_uri, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ presentazione: pres }),
      });
    const stati = (await Promise.all([invia(), invia()])).map((r) => r.status).sort();
    assert.deepEqual(stati, [200, 409]);
  });

  it("rifiuta una presentazione non leggibile", async () => {
    const { richiesta } = await nuovaRichiesta(s);
    const r = await fetch(richiesta.response_uri, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ presentazione: "non-è-un-sd-jwt" }),
    });
    const e = await r.json();
    assert.equal(e.accettata, false);
    assert.equal(e.controlli.firma.superato, false);
  });

  it("RNF9: la verifica funziona anche con il servizio dell'emittente spento", async () => {
    const { idWallet } = await rilasciaESalva(s);
    await s.emittente.chiudi();
    const e = await presenta(s, idWallet);
    assert.equal(e.accettata, true, e.motivo);
  });

  it("RF2: dopo la revoca dell'accreditamento le credenziali sono rifiutate", async () => {
    const credenziali = s.wallet.wallet.archivio.credenziali();
    const valida = credenziali.at(-1)!;
    await s.ente.registro.revoca(EMITTENTE_DEMO.did);
    const e = await presenta(s, valida.id);
    assert.equal(e.accettata, false);
    assert.equal(e.controlli.accreditamento.superato, false);
    assert.match(e.controlli.accreditamento.dettaglio, /revocato/);
  });
});
