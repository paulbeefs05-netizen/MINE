/**
 * npm run scenario: esegue lo scenario dimostrativo completo usando le API HTTP
 * dei componenti, come farebbero le pagine web (attività 3.6).
 *
 *  1. l'ente accredita l'università nel registro (RF1)
 *  2. l'università rilascia una micro-credenziale al wallet di Maria (RF4)
 *  3. Maria la accetta e la salva nel wallet (RF9)
 *  4. un'azienda chiede titolo, ECTS e voto; Maria mostra solo quei dati (RF10, RF12)
 *  5. il verificatore controlla firma, accreditamento e stato: accettata (RF13-RF15)
 *  6. l'università revoca la credenziale (RF8): la nuova verifica fallisce
 *  7. l'ente revoca l'accreditamento (RF2): anche le altre credenziali vengono rifiutate
 *
 * Se i componenti non sono già avviati ("npm run avvia"), lo scenario avvia da
 * solo un sistema temporaneo.
 */
import { URL_DEFAULT } from "@mine/common/config";
import type { CredenzialeEmessa, EsitoVerifica } from "@mine/common/tipi";
import { avviaSistema, type Sistema } from "./sistema.ts";

async function chiama<T>(url: string, metodo = "GET", corpo?: unknown): Promise<T> {
  const r = await fetch(url, {
    method: metodo,
    headers: corpo ? { "content-type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const testo = await r.text();
  const json = testo ? JSON.parse(testo) : undefined;
  if (!r.ok) throw new Error(`${metodo} ${url}: ${json?.errore ?? r.status} ${(json?.dettagli ?? []).join("; ")}`);
  return json as T;
}

async function raggiungibile(url: string) {
  try {
    return (await fetch(`${url}/api/info`, { signal: AbortSignal.timeout(1000) })).ok;
  } catch {
    return false;
  }
}

const passo = (n: number, testo: string) => console.log(`\n${n}. ${testo}`);
const stampaEsito = (e: EsitoVerifica) => {
  console.log(`   Esito: ${e.accettata ? "ACCETTATA" : "RIFIUTATA"}${e.motivo ? ` – ${e.motivo}` : ""}`);
  for (const [nome, c] of Object.entries(e.controlli)) console.log(`     ${c.superato ? "✔" : "✘"} ${nome}: ${c.dettaglio}`);
  if (Object.keys(e.datiPresentati).length) console.log("   Dati mostrati:", JSON.stringify(e.datiPresentati));
};

export const DATI_MARIA = {
  givenName: "Maria",
  familyName: "Rossi",
  birthDate: "2002-05-14",
  title: "Fondamenti di blockchain e credenziali verificabili",
  learningOutcomes: [
    "Descrivere il funzionamento di una blockchain permissioned",
    "Emettere e verificare credenziali W3C con divulgazione selettiva",
  ],
  workload: 3,
  eqfLevel: 6,
  assessment: "Esame scritto con progetto finale",
  participation: "mista",
  qualityAssurance: "Valutazione interna del corso di laurea, accreditato ANVUR",
  grade: "28/30",
};

export async function eseguiScenario(url: { ente: string; emittente: string; wallet: string; verificatore: string }) {
  passo(1, "L'ente di accreditamento registra l'università nel registro");
  const infoEmittente = await chiama<{ did: string; nome: string; account: string; publicKeyJwk: unknown; accreditato: boolean }>(`${url.emittente}/api/info`);
  if (infoEmittente.accreditato) console.log("   L'università era già accreditata");
  else {
    await chiama(`${url.ente}/api/emittenti`, "POST", infoEmittente);
    console.log(`   ${infoEmittente.nome} (${infoEmittente.did}) accreditata`);
  }

  passo(2, "L'università rilascia due micro-credenziali al wallet di Maria");
  const prima = await chiama<CredenzialeEmessa>(`${url.emittente}/api/credenziali`, "POST", { dati: DATI_MARIA, wallet: url.wallet });
  const seconda = await chiama<CredenzialeEmessa>(`${url.emittente}/api/credenziali`, "POST", {
    dati: { ...DATI_MARIA, title: "Protezione dei dati personali nei sistemi distribuiti", grade: "30/30" },
    wallet: url.wallet,
  });
  console.log(`   Rilasciate: "${prima.titolo}" (posizione ${prima.indice}) e "${seconda.titolo}" (posizione ${seconda.indice})`);

  passo(3, "Maria accetta le credenziali nel wallet");
  const offerte = await chiama<{ id: string; titolo: string }[]>(`${url.wallet}/api/offerte`);
  const salvate: { id: string; titolo: string }[] = [];
  for (const o of offerte) salvate.push(await chiama(`${url.wallet}/api/offerte/${o.id}/accetta`, "POST"));
  const credPrima = salvate.find((c) => c.titolo === prima.titolo)!;
  const credSeconda = salvate.find((c) => c.titolo === seconda.titolo)!;
  console.log(`   Credenziali nel wallet: ${salvate.length}`);

  const presenta = async (idCredenziale: string, campi: string[], richiesti = ["title", "workload", "grade"]) => {
    const { request_uri } = await chiama<{ request_uri: string }>(`${url.verificatore}/api/richieste`, "POST", {
      campi: richiesti,
      scopo: "Selezione per uno stage",
    });
    return chiama<EsitoVerifica>(`${url.wallet}/api/presentazioni`, "POST", { credenziale: idCredenziale, richiesta: request_uri, campi });
  };

  passo(4, "L'azienda chiede titolo, ECTS e voto; Maria mostra solo questi dati");
  const e1 = await presenta(credPrima.id, ["title", "workload", "grade"]);
  stampaEsito(e1);

  passo(5, "L'università revoca la prima credenziale; Maria prova a presentarla di nuovo");
  await chiama(`${url.emittente}/api/credenziali/${prima.id}/revoca`, "POST");
  const e2 = await presenta(credPrima.id, ["title", "workload", "grade"]);
  stampaEsito(e2);

  passo(6, "La seconda credenziale, non revocata, è ancora accettata");
  const e3 = await presenta(credSeconda.id, ["title", "grade"]);
  stampaEsito(e3);

  passo(7, "L'ente revoca l'accreditamento dell'università");
  await chiama(`${url.ente}/api/emittenti/revoca`, "POST", { did: infoEmittente.did });
  const e4 = await presenta(credSeconda.id, ["title", "grade"]);
  stampaEsito(e4);

  const atteso = e1.accettata && !e2.accettata && e3.accettata && !e4.accettata;
  console.log(`\nScenario ${atteso ? "completato come previsto" : "NON completato come previsto"}.`);
  return { atteso, esiti: [e1, e2, e3, e4] };
}

// Esecuzione da riga di comando
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("scenario-demo.ts")) {
  let sistema: Sistema | undefined;
  let url = URL_DEFAULT;
  if (!(await raggiungibile(url.emittente))) {
    console.log("Componenti non avviati: avvio un sistema temporaneo per lo scenario.");
    sistema = await avviaSistema({ silenzioso: true, compila: true });
    url = { ente: sistema.ente.url, emittente: sistema.emittente.url, wallet: sistema.wallet.url, verificatore: sistema.verificatore.url };
  }
  try {
    const { atteso } = await eseguiScenario(url);
    process.exitCode = atteso ? 0 : 1;
  } finally {
    await sistema?.ferma();
  }
}
