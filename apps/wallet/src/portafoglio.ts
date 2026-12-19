/**
 * Wallet del titolare (attività 3.4): riceve le credenziali e le conserva (RF9).
 */
import crypto from "node:crypto";
import path from "node:path";
import { caricaOCreaChiavi, impronta, verificaFirma, type CoppiaChiavi } from "@mine/common/chiavi";
import { decodifica, istanzaSdJwt, TIPO_CREDENZIALE } from "@mine/common/sdjwt";
import type { JwkPubblica, OffertaCredenziale, PayloadCredenziale } from "@mine/common/tipi";
import { ErroreRichiesta } from "@mine/common/web";
import { ArchivioWallet, type CredenzialeSalvata } from "./archivio.ts";

export interface VistaCredenziale {
  id: string;
  emittente: string;
  didEmittente: string;
  titolo: string;
  rilasciataIl: string;
  ricevutaIl?: string;
  campi: Record<string, unknown>;
  divulgabili: string[];
}

export class Portafoglio {
  readonly archivio: ArchivioWallet;
  /** Chiave del titolare: la parte privata resta in questo processo (RNF5). */
  protected readonly chiavi: CoppiaChiavi;

  constructor(readonly cartellaDati: string) {
    this.chiavi = caricaOCreaChiavi(path.join(cartellaDati, "chiave-titolare.json"));
    this.archivio = new ArchivioWallet(path.join(cartellaDati, "wallet.json"));
  }

  get chiavePubblica(): JwkPubblica {
    return this.chiavi.pubblica;
  }

  /**
   * Controlla che la credenziale offerta sia integra e legata alla chiave del
   * titolare. La fiducia nell'emittente la valuta il verificatore, non il wallet.
   */
  private async controllaCredenziale(credenziale: string) {
    let d;
    try {
      d = await decodifica(credenziale);
    } catch {
      throw new ErroreRichiesta("La credenziale non è un SD-JWT valido");
    }
    if (d.intestazione.typ !== TIPO_CREDENZIALE) throw new ErroreRichiesta("Tipo di credenziale non supportato");
    const chiaveEmittente = d.intestazione.jwk as JwkPubblica | undefined;
    if (!chiaveEmittente) throw new ErroreRichiesta("La credenziale non indica la chiave dell'emittente");
    const sd = istanzaSdJwt({ verifier: (dati, firma) => verificaFirma(chiaveEmittente, dati, firma) });
    try {
      await sd.verify(credenziale);
    } catch {
      throw new ErroreRichiesta("La firma della credenziale non è valida");
    }
    const cnf = d.dati.cnf?.jwk;
    if (!cnf || impronta(cnf) !== impronta(this.chiavi.pubblica)) {
      throw new ErroreRichiesta("La credenziale non è legata alla chiave di questo wallet");
    }
    return d;
  }

  /** L'emittente consegna una credenziale: resta in attesa finché il titolare non la accetta. */
  async riceviOfferta(o: OffertaCredenziale) {
    if (!o?.credenziale) throw new ErroreRichiesta("Credenziale mancante");
    await this.controllaCredenziale(o.credenziale);
    const offerta = {
      id: crypto.randomUUID(),
      credenziale: o.credenziale,
      emittente: o.emittente ?? "Emittente sconosciuto",
      arrivataIl: new Date().toISOString(),
    };
    this.archivio.aggiungiOfferta(offerta);
    return { id: offerta.id };
  }

  /** RF9: il titolare salva la credenziale nel wallet. */
  async accettaOfferta(id: string): Promise<VistaCredenziale> {
    const o = this.archivio.offerta(id);
    if (!o) throw new ErroreRichiesta("Offerta non trovata", [], 404);
    const salvata: CredenzialeSalvata = {
      id: crypto.randomUUID(),
      credenziale: o.credenziale,
      emittente: o.emittente,
      ricevutaIl: new Date().toISOString(),
    };
    this.archivio.aggiungiCredenziale(salvata);
    this.archivio.rimuoviOfferta(id);
    return this.vista(salvata.id, salvata.credenziale, salvata.ricevutaIl);
  }

  rifiutaOfferta(id: string) {
    if (!this.archivio.offerta(id)) throw new ErroreRichiesta("Offerta non trovata", [], 404);
    this.archivio.rimuoviOfferta(id);
  }

  eliminaCredenziale(id: string) {
    if (!this.archivio.credenziale(id)) throw new ErroreRichiesta("Credenziale non trovata", [], 404);
    this.archivio.rimuoviCredenziale(id);
  }

  async vista(id: string, credenziale: string, ricevutaIl?: string): Promise<VistaCredenziale> {
    const d = await decodifica(credenziale);
    const p = d.dati as PayloadCredenziale;
    return {
      id,
      emittente: p.issuer?.name ?? "",
      didEmittente: p.iss,
      titolo: String(p.credentialSubject?.title ?? "Micro-credenziale"),
      rilasciataIl: p.validFrom,
      ricevutaIl,
      campi: { ...p.credentialSubject },
      divulgabili: d.divulgabili
        .filter((k) => k.startsWith("credentialSubject."))
        .map((k) => k.slice("credentialSubject.".length)),
    };
  }

  async elencoCredenziali(): Promise<VistaCredenziale[]> {
    return Promise.all(this.archivio.credenziali().map((c) => this.vista(c.id, c.credenziale, c.ricevutaIl)));
  }

  async elencoOfferte(): Promise<(VistaCredenziale & { arrivataIl: string })[]> {
    return Promise.all(
      this.archivio.offerte().map(async (o) => ({ ...(await this.vista(o.id, o.credenziale)), emittente: o.emittente, arrivataIl: o.arrivataIl })),
    );
  }
}
