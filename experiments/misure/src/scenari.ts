/**
 * Scenari dimostrativi (attività 4.2):
 *  - RNF3: un emittente non accreditato imita il profilo di uno reale
 *    (attacco descritto da Baldi et al., 2019): tutte le presentazioni devono
 *    essere rifiutate;
 *  - credenziale revocata: deve essere rifiutata;
 *  - RNF9: con il servizio dell'emittente spento la verifica continua a funzionare.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chiaveDemo, EMITTENTE_DEMO } from "@mine/common/config";
import type { EsitoVerifica } from "@mine/common/tipi";
import { ServizioEmittente } from "@mine/emittente/servizio";
import { avviaSistema, type Sistema } from "../../../scripts/sistema.ts";
import { eseguitoDirettamente, intestazioneData, salvaRisultato, tabella } from "./comune.ts";
import { DATI } from "./tempi-verifica.ts";

async function presenta(s: Sistema, idCredenziale: string): Promise<EsitoVerifica> {
  const r = await fetch(`${s.verificatore.url}/api/richieste`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ campi: ["title", "grade"] }),
  });
  const { request_uri } = (await r.json()) as { request_uri: string };
  return s.wallet.wallet.presenta(idCredenziale, request_uri, ["title", "grade"]);
}

async function credenzialeDa(s: Sistema, emittente: ServizioEmittente) {
  const { credenziale } = await emittente.firma(DATI, s.wallet.wallet.chiavePubblica);
  const { id } = await s.wallet.wallet.riceviOfferta({ credenziale, emittente: emittente.opzioni.identita.nome });
  return (await s.wallet.wallet.accettaOfferta(id)).id;
}

function emittenteFalso(s: Sistema, did: string, indiceAccount: number) {
  return ServizioEmittente.avvia({
    rpcUrl: s.rpcUrl,
    deployment: s.deployment,
    chiaveAccount: chiaveDemo(indiceAccount),
    identita: { did, nome: EMITTENTE_DEMO.nome, paese: "IT" },
    cartellaDati: fs.mkdtempSync(path.join(os.tmpdir(), "mine-falso-")),
  });
}

export async function eseguiScenari(tentativi = 20, portaNodo = 8623) {
  const s = await avviaSistema({ portaNodo, silenzioso: true, accreditaEmittente: true, compila: true });
  try {
    const righe: { scenario: string; tentativi: number; atteso: string; ottenuto: string; motivo: string; ok: boolean }[] = [];

    // RNF3, variante 1: stesso nome dell'università, DID simile ma diverso.
    const falso1 = await emittenteFalso(s, "did:web:universita-demo.example.it", 3);
    // RNF3, variante 2: stesso DID dell'università, ma chiave e account propri.
    const falso2 = await emittenteFalso(s, EMITTENTE_DEMO.did, 4);
    for (const [nome, falso] of [
      ["RNF3 – profilo imitato, DID diverso", falso1],
      ["RNF3 – DID dell'università, chiave diversa", falso2],
    ] as const) {
      let rifiutate = 0;
      let motivo = "";
      for (let i = 0; i < tentativi; i++) {
        const e = await presenta(s, await credenzialeDa(s, falso));
        if (!e.accettata) rifiutate++;
        motivo = e.motivo ?? "";
      }
      righe.push({ scenario: nome, tentativi, atteso: "100% rifiutate", ottenuto: `${(rifiutate / tentativi) * 100}% rifiutate`, motivo, ok: rifiutate === tentativi });
    }

    // Credenziale revocata
    const record = await s.emittente.servizio.rilascia(DATI, s.wallet.url);
    const offerta = s.wallet.wallet.archivio.offerte().at(-1)!;
    const { id } = await s.wallet.wallet.accettaOfferta(offerta.id);
    const prima = await presenta(s, id);
    await s.emittente.servizio.revoca(record.id);
    const dopo = await presenta(s, id);
    righe.push({
      scenario: "Credenziale revocata",
      tentativi: 1,
      atteso: "accettata prima, rifiutata dopo la revoca",
      ottenuto: `${prima.accettata ? "accettata" : "rifiutata"} prima, ${dopo.accettata ? "accettata" : "rifiutata"} dopo`,
      motivo: dopo.motivo ?? "",
      ok: prima.accettata && !dopo.accettata,
    });

    // RNF9: emittente spento
    await s.emittente.servizio.rilascia(DATI, s.wallet.url);
    const off2 = s.wallet.wallet.archivio.offerte().at(-1)!;
    const id2 = (await s.wallet.wallet.accettaOfferta(off2.id)).id;
    await s.emittente.chiudi();
    const spento = await presenta(s, id2);
    righe.push({
      scenario: "RNF9 – servizio dell'emittente spento",
      tentativi: 1,
      atteso: "accettata",
      ottenuto: spento.accettata ? "accettata" : "rifiutata",
      motivo: spento.motivo ?? "verifica eseguita solo con la catena",
      ok: spento.accettata,
    });

    const markdown = [
      "# Scenari dimostrativi",
      "",
      intestazioneData(),
      "",
      tabella(
        ["Scenario", "Tentativi", "Atteso", "Ottenuto", "Motivo dell'ultimo esito", "Esito"],
        righe.map((r) => [r.scenario, r.tentativi, r.atteso, r.ottenuto, r.motivo, r.ok ? "✔" : "✘"]),
      ),
      "",
    ].join("\n");
    salvaRisultato("scenari", markdown, righe);
    return righe;
  } finally {
    await s.ferma();
  }
}

if (eseguitoDirettamente(import.meta.url)) await eseguiScenari();
