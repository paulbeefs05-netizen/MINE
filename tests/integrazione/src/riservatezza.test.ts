/**
 * Test sui dati personali (attività 4.1):
 *  - RNF13: sulla catena non finisce nessun dato del titolare, nemmeno come impronta;
 *  - RNF5: nessun messaggio inviato dal wallet contiene la chiave privata del titolare.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { keccak256, toUtf8Bytes } from "ethers";
import { provider } from "@mine/common/catena";
import type { Sistema } from "../../../scripts/sistema.ts";
import { DATI_PROVA, presenta, rilasciaESalva, sistemaDiProva } from "./aiuti.ts";

let s: Sistema;
const inviati: { url: string; corpo: string }[] = [];
const fetchOriginale = globalThis.fetch;

describe("Riservatezza", () => {
  before(async () => {
    s = await sistemaDiProva(8612);
    // Registra tutti i messaggi HTTP inviati nel processo: il wallet usa fetch per parlare con il verificatore.
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      inviati.push({ url: String(input), corpo: typeof init?.body === "string" ? init.body : "" });
      return fetchOriginale(input, init);
    }) as typeof fetch;

    // Scenario completo: rilascio, presentazioni, revoca.
    const a = await rilasciaESalva(s);
    const b = await rilasciaESalva(s, { ...DATI_PROVA, givenName: "Luca", familyName: "Bianchi", grade: "30/30" });
    await presenta(s, a.idWallet, ["title", "grade", "givenName"]);
    await presenta(s, b.idWallet, ["familyName", "birthDate"]);
    await s.emittente.servizio.revoca(a.record.id);
    await presenta(s, a.idWallet, ["title"]);
  });

  after(async () => {
    globalThis.fetch = fetchOriginale;
    await s?.ferma();
  });

  it("RNF13: nessun dato del titolare nelle transazioni e negli eventi", async () => {
    const p = provider(s.rpcUrl);
    const ultimo = Number(await p.send("eth_blockNumber", []));
    const valori = ["Maria", "Rossi", "Luca", "Bianchi", "2002-05-14", "28/30", "30/30", DATI_PROVA.title];
    // Cerca i valori in chiaro (UTF-8, in esadecimale) e le loro impronte SHA-256 e Keccak.
    const cercati = valori.flatMap((v) => {
      const hex = Buffer.from(v).toString("hex");
      return [hex, crypto.createHash("sha256").update(v).digest("hex"), keccak256(toUtf8Bytes(v)).slice(2)];
    });
    let analizzati = 0;
    for (let n = 0; n <= ultimo; n++) {
      const blocco = await p.getBlock(n);
      for (const hash of blocco?.transactions ?? []) {
        const tx = (await p.getTransaction(hash))!;
        const ricevuta = await p.getTransactionReceipt(hash);
        const testo = [tx.data, ...(ricevuta?.logs ?? []).map((l) => l.data + l.topics.join(""))].join("").toLowerCase();
        for (const c of cercati) assert.ok(!testo.includes(c), `dato del titolare trovato nella transazione ${tx.hash}`);
        analizzati++;
      }
    }
    assert.ok(analizzati >= 5, `lo scenario deve aver prodotto delle transazioni (blocchi ${ultimo}, transazioni ${analizzati})`);
  });

  it("RNF5: i messaggi inviati dal wallet non contengono la chiave privata", () => {
    const chiave = JSON.parse(fs.readFileSync(path.join(s.cartellaDati, "wallet", "chiave-titolare.json"), "utf8"));
    const segreto: string = chiave.privata.d;
    const versoVerificatore = inviati.filter((m) => m.url.startsWith(s.verificatore.url));
    assert.ok(versoVerificatore.length >= 3, "il wallet deve aver contattato il verificatore");
    for (const m of inviati) {
      assert.ok(!m.corpo.includes(segreto), `chiave privata trovata in un messaggio verso ${m.url}`);
      assert.ok(!m.corpo.includes(Buffer.from(segreto, "base64url").toString("hex")), `chiave privata (hex) verso ${m.url}`);
    }
  });

  it("RNF5: la presentazione contiene solo SD-JWT e Key Binding JWT", () => {
    const presentazioni = inviati.filter((m) => m.url.endsWith("/risposta"));
    for (const m of presentazioni) assert.deepEqual(Object.keys(JSON.parse(m.corpo)), ["presentazione"]);
  });
});
