/**
 * RNF7: una verifica completa (RF13) deve durare al massimo 3 secondi nel 95%
 * dei casi, su un portatile collegato a un nodo della rete di prova.
 *
 * Esegue 100 verifiche consecutive e misura due tempi:
 *  - la verifica (i tre controlli, comprese le letture dalla catena);
 *  - il ciclo completo: richiesta del verificatore, presentazione del wallet,
 *    invio e risposta con l'esito.
 */
import { performance } from "node:perf_hooks";
import { avviaSistema } from "../../../scripts/sistema.ts";
import { eseguitoDirettamente, fmt, intestazioneData, media, percentile, salvaRisultato, tabella } from "./comune.ts";

export const DATI = {
  givenName: "Maria",
  familyName: "Rossi",
  birthDate: "2002-05-14",
  title: "Fondamenti di blockchain e credenziali verificabili",
  learningOutcomes: ["Descrivere una blockchain permissioned"],
  workload: 3,
  eqfLevel: 6,
  assessment: "Esame scritto",
  participation: "mista",
  qualityAssurance: "Valutazione interna",
  grade: "28/30",
};

const LIMITE_MS = 3000;

export async function misuraTempiVerifica(ripetizioni = 100, portaNodo = 8622) {
  const s = await avviaSistema({ portaNodo, silenzioso: true, accreditaEmittente: true, compila: true });
  try {
    await s.emittente.servizio.rilascia(DATI, s.wallet.url);
    const offerta = s.wallet.wallet.archivio.offerte()[0];
    const { id } = await s.wallet.wallet.accettaOfferta(offerta.id);

    const verifica: number[] = [];
    const ciclo: number[] = [];
    let accettate = 0;
    for (let i = 0; i < ripetizioni; i++) {
      const t0 = performance.now();
      const r = await fetch(`${s.verificatore.url}/api/richieste`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ campi: ["title", "workload", "grade"] }),
      });
      const { request_uri } = (await r.json()) as { request_uri: string };
      const esito = await s.wallet.wallet.presenta(id, request_uri, ["title", "workload", "grade"]);
      ciclo.push(performance.now() - t0);
      verifica.push(esito.durataMs);
      if (esito.accettata) accettate++;
    }

    const p95v = percentile(verifica, 95);
    const p95c = percentile(ciclo, 95);
    const righe = [
      ["Verifica (tre controlli)", fmt(media(verifica)), fmt(percentile(verifica, 50)), fmt(p95v), fmt(Math.max(...verifica))],
      ["Ciclo completo", fmt(media(ciclo)), fmt(percentile(ciclo, 50)), fmt(p95c), fmt(Math.max(...ciclo))],
    ];
    const markdown = [
      "# RNF7 – Tempi di verifica",
      "",
      intestazioneData(),
      "",
      `${ripetizioni} verifiche consecutive della stessa credenziale (titolo, ECTS e voto), con il nodo Hardhat in locale. Presentazioni accettate: ${accettate} su ${ripetizioni}.`,
      "",
      tabella(["Tempo (ms)", "Media", "Mediana", "95° percentile", "Massimo"], righe),
      "",
      `**Esito RNF7:** ${p95c <= LIMITE_MS ? "soddisfatto" : "non soddisfatto"}: il 95% dei cicli completi dura al massimo ${fmt(p95c)} ms (limite ${fmt(LIMITE_MS, 0)} ms).`,
      "",
    ].join("\n");
    salvaRisultato("tempi-verifica", markdown, { ripetizioni, accettate, verificaMs: verifica, cicloMs: ciclo });
    return { p95Verifica: p95v, p95Ciclo: p95c, accettate, ripetizioni };
  } finally {
    await s.ferma();
  }
}

if (eseguitoDirettamente(import.meta.url)) await misuraTempiVerifica();
