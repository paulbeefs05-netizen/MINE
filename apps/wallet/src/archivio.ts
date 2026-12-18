/**
 * Archivio locale del wallet: credenziali salvate e offerte in attesa.
 * La chiave privata del titolare è in un file separato e non viene mai inviata (RNF5).
 */
import fs from "node:fs";
import path from "node:path";

export interface CredenzialeSalvata {
  id: string;
  credenziale: string; // SD-JWT completo, con tutte le divulgazioni
  emittente: string;
  ricevutaIl: string;
}

export interface OffertaInAttesa {
  id: string;
  credenziale: string;
  emittente: string;
  arrivataIl: string;
}

interface Contenuto {
  credenziali: CredenzialeSalvata[];
  offerte: OffertaInAttesa[];
}

export class ArchivioWallet {
  private dati: Contenuto;

  constructor(private readonly file: string) {
    this.dati = fs.existsSync(file)
      ? (JSON.parse(fs.readFileSync(file, "utf8")) as Contenuto)
      : { credenziali: [], offerte: [] };
  }

  private salva() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.dati, null, 2), { mode: 0o600 });
  }

  credenziali() {
    return [...this.dati.credenziali];
  }

  offerte() {
    return [...this.dati.offerte];
  }

  credenziale(id: string) {
    return this.dati.credenziali.find((c) => c.id === id);
  }

  offerta(id: string) {
    return this.dati.offerte.find((o) => o.id === id);
  }

  aggiungiOfferta(o: OffertaInAttesa) {
    this.dati.offerte.push(o);
    this.salva();
  }

  rimuoviOfferta(id: string) {
    this.dati.offerte = this.dati.offerte.filter((o) => o.id !== id);
    this.salva();
  }

  aggiungiCredenziale(c: CredenzialeSalvata) {
    this.dati.credenziali.push(c);
    this.salva();
  }

  rimuoviCredenziale(id: string) {
    this.dati.credenziali = this.dati.credenziali.filter((c) => c.id !== id);
    this.salva();
  }
}
