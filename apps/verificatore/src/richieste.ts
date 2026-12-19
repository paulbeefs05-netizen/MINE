/**
 * Richieste di presentazione del verificatore (attività 3.5, RF12).
 * Ogni richiesta ha un nonce casuale e accetta una sola presentazione: prenota()
 * la segna come usata appena arriva, prima dei controlli, così di due
 * presentazioni arrivate insieme viene verificata solo la prima.
 */
import crypto from "node:crypto";
import { CAMPI, type CampoCredenziale, type EsitoVerifica, type RichiestaPresentazione } from "@mine/common/tipi";
import { ErroreRichiesta } from "@mine/common/web";

const DURATA_MS = 15 * 60 * 1000;

interface Voce {
  richiesta: RichiestaPresentazione;
  scadenza: number;
  usata: boolean;
  esito?: EsitoVerifica;
}

export class ArchivioRichieste {
  private voci = new Map<string, Voce>();

  constructor(private readonly nomeVerificatore: string) {}

  crea(base: string, campi: string[], scopo: string): RichiestaPresentazione {
    const validi = new Set(CAMPI.map((c) => c.chiave as string));
    const scelti = [...new Set(campi)].filter((c) => validi.has(c)) as CampoCredenziale[];
    if (scelti.length === 0) throw new ErroreRichiesta("Scegli almeno un dato da richiedere");
    this.pulisci();
    const id = crypto.randomUUID();
    const richiesta: RichiestaPresentazione = {
      id,
      client_id: base,
      nome_verificatore: this.nomeVerificatore,
      nonce: crypto.randomBytes(16).toString("base64url"),
      campi: scelti,
      scopo: scopo?.trim() || "Verifica di una micro-credenziale",
      response_uri: `${base}/api/richieste/${id}/risposta`,
      creata_il: new Date().toISOString(),
    };
    this.voci.set(id, { richiesta, scadenza: Date.now() + DURATA_MS, usata: false });
    return richiesta;
  }

  leggi(id: string): Voce {
    const v = this.voci.get(id);
    if (!v || v.scadenza < Date.now()) throw new ErroreRichiesta("Richiesta non trovata o scaduta", [], 404);
    return v;
  }

  /**
   * Controlla che la richiesta non sia scaduta e non sia già stata usata, e la
   * segna subito come usata. Tra il controllo e la scrittura non c'è nessuna
   * attesa, quindi due presentazioni arrivate insieme non passano entrambe.
   */
  prenota(id: string): Voce {
    const v = this.leggi(id);
    if (v.usata) throw new ErroreRichiesta("Questa richiesta ha già ricevuto una presentazione", [], 409);
    v.usata = true;
    return v;
  }

  /** Registra l'esito della verifica nella richiesta. */
  registraEsito(id: string, esito: EsitoVerifica) {
    const v = this.leggi(id);
    v.esito = esito;
  }

  private pulisci() {
    const ora = Date.now();
    for (const [id, v] of this.voci) if (v.scadenza < ora) this.voci.delete(id);
  }
}
