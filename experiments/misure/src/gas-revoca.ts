/**
 * RNF8: costo in gas della revoca con le liste di stato a confronto con un
 * registro con una voce per credenziale (come in Cerberus), con lotti di 1, 10,
 * 100 e 1.000 revoche.
 *
 * Le posizioni revocate sono scelte a caso, come fa l'emittente di MINE quando
 * assegna le posizioni. Misuriamo due casi:
 *  - lista nuova: ogni revoca cade quasi sempre in una parola da 256 bit ancora
 *    vuota, che costa come una voce nuova (caso peggiore per la bitstring);
 *  - lista in uso: la lista contiene già 2.000 revoche, quindi quasi tutte le
 *    parole sono già scritte e una nuova revoca modifica una parola esistente.
 * Un lotto troppo grande per un blocco viene diviso in transazioni da 200 revoche.
 */
import crypto from "node:crypto";
import { account } from "@mine/common/catena";
import { CHIAVE } from "@mine/common/config";
import { installaContratto } from "@mine/common/deploy";
import { ClientListeDiStato, DIMENSIONE_MINIMA } from "@mine/common/lista-di-stato";
import { avviaNodo, compilaContratti } from "@mine/common/rete-locale";
import { eseguitoDirettamente, fmt, intestazioneData, salvaRisultato, tabella } from "./comune.ts";

const LOTTI = [1, 10, 100, 1000];
const PER_TRANSAZIONE = 200;
const REVOCHE_PRECEDENTI = 2000;

function indiciCasuali(n: number, esclusi = new Set<number>()): number[] {
  const s = new Set<number>();
  while (s.size < n) {
    const i = crypto.randomInt(0, DIMENSIONE_MINIMA);
    if (!esclusi.has(i)) s.add(i);
  }
  return [...s];
}

function aBlocchi<T>(v: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < v.length; i += n) out.push(v.slice(i, i + n));
  return out;
}

export async function misuraGasRevoca(portaNodo = 8621) {
  await compilaContratti();
  const nodo = await avviaNodo(portaNodo);
  try {
    const firmatario = account(CHIAVE.deployer, nodo.rpcUrl);
    const contrattoListe = await installaContratto("StatusListRegistry", firmatario);
    const contrattoVoci = await installaContratto("PerCredentialRevocation", firmatario, [], "confronto");
    const liste = new ClientListeDiStato(await contrattoListe.getAddress(), firmatario);

    const voci = contrattoVoci as unknown as {
      revokeBatch: (h: string[]) => Promise<{ wait: () => Promise<{ gasUsed: bigint }> }>;
    };

    /** Revoca gli indici in transazioni da PER_TRANSAZIONE e restituisce il gas totale. */
    const revocaListe = async (listId: number, indici: number[]) => {
      let gas = 0n;
      for (const blocco of aBlocchi(indici, PER_TRANSAZIONE)) gas += (await liste.revocaLotto(listId, blocco)).gasUsed;
      return Number(gas);
    };
    const revocaVoci = async (n: number) => {
      let gas = 0n;
      const impronte = Array.from({ length: n }, () => "0x" + crypto.randomBytes(32).toString("hex"));
      for (const blocco of aBlocchi(impronte, PER_TRANSAZIONE)) gas += (await (await voci.revokeBatch(blocco)).wait()).gasUsed;
      return Number(gas);
    };

    // Lista "in uso": REVOCHE_PRECEDENTI revoche già presenti.
    const listaInUso = await liste.creaLista(DIMENSIONE_MINIMA);
    const giaRevocati = indiciCasuali(REVOCHE_PRECEDENTI);
    await revocaListe(listaInUso, giaRevocati);
    const esclusi = new Set(giaRevocati);

    const righe: { lotto: number; transazioni: number; gasListaNuova: number; gasListaInUso: number; gasVoci: number }[] = [];
    for (const n of LOTTI) {
      const gasListaNuova = await revocaListe(await liste.creaLista(DIMENSIONE_MINIMA), indiciCasuali(n));
      const nuovi = indiciCasuali(n, esclusi);
      nuovi.forEach((i) => esclusi.add(i));
      const gasListaInUso = await revocaListe(listaInUso, nuovi);
      const gasVoci = await revocaVoci(n);
      const transazioni = Math.ceil(n / PER_TRANSAZIONE);
      righe.push({ lotto: n, transazioni, gasListaNuova, gasListaInUso, gasVoci });
      console.log(`Lotto da ${n}: lista nuova ${gasListaNuova} gas, lista in uso ${gasListaInUso} gas, una voce per credenziale ${gasVoci} gas`);
    }

    const soddisfatto = righe.every((r) => r.gasListaInUso < r.gasVoci);
    const markdown = [
      "# RNF8 – Costo in gas della revoca",
      "",
      intestazioneData(),
      "",
      "Confronto tra la lista di stato a bitstring di MINE (`StatusListRegistry.revokeBatch`) e un registro con una voce per credenziale (`PerCredentialRevocation.revokeBatch`, come in Cerberus). Le posizioni sono casuali; i lotti oltre 200 revoche sono divisi in più transazioni.",
      "",
      `- **Lista nuova:** la lista non contiene revoche, quindi quasi ogni revoca scrive una parola da 256 bit ancora vuota.`,
      `- **Lista in uso:** la lista contiene già ${fmt(REVOCHE_PRECEDENTI, 0)} revoche: è la situazione normale di un emittente attivo.`,
      "",
      tabella(
        ["Revoche", "Transazioni", "Lista nuova (gas)", "Lista in uso (gas)", "Una voce per credenziale (gas)", "Gas per revoca: lista in uso / voce", "Risparmio (lista in uso)"],
        righe.map((r) => [
          fmt(r.lotto, 0),
          r.transazioni,
          fmt(r.gasListaNuova, 0),
          fmt(r.gasListaInUso, 0),
          fmt(r.gasVoci, 0),
          `${fmt(r.gasListaInUso / r.lotto, 0)} / ${fmt(r.gasVoci / r.lotto, 0)}`,
          `${fmt((1 - r.gasListaInUso / r.gasVoci) * 100)}%`,
        ]),
      ),
      "",
      `**Esito RNF8:** ${soddisfatto ? "soddisfatto" : "non soddisfatto"} per una lista in uso. Con una lista appena creata il vantaggio si riduce, perché le prime revoche scrivono parole vuote e costano quanto una voce nuova.`,
      "",
    ].join("\n");
    salvaRisultato("gas-revoca", markdown, righe);
    return righe;
  } finally {
    await nodo.ferma();
  }
}

if (eseguitoDirettamente(import.meta.url)) await misuraGasRevoca();
