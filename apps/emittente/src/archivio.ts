/**
 * Archivio locale dell'emittente: lista di stato in uso e credenziali emesse.
 * I dati dei titolari restano qui, fuori dalla catena (RNF13).
 */
import fs from "node:fs";
import path from "node:path";
import type { CredenzialeEmessa } from "@mine/common/tipi";

interface Contenuto {
  listId?: number;
  dimensioneLista?: number;
  credenziali: CredenzialeEmessa[];
}

export class ArchivioEmittente {
  private dati: Contenuto;

  constructor(private readonly file: string) {
    this.dati = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Contenuto) : { credenziali: [] };
  }

  private salva() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.dati, null, 2));
  }

  get listId() {
    return this.dati.listId;
  }

  get dimensioneLista() {
    return this.dati.dimensioneLista;
  }

  impostaLista(listId: number, dimensione: number) {
    this.dati.listId = listId;
    this.dati.dimensioneLista = dimensione;
    this.salva();
  }

  elenco(): CredenzialeEmessa[] {
    return [...this.dati.credenziali].sort((a, b) => b.emessaIl.localeCompare(a.emessaIl));
  }

  trova(id: string) {
    return this.dati.credenziali.find((c) => c.id === id);
  }

  indiciUsati(listId: number): Set<number> {
    return new Set(this.dati.credenziali.filter((c) => c.listId === listId).map((c) => c.indice));
  }

  aggiungi(c: CredenzialeEmessa) {
    this.dati.credenziali.push(c);
    this.salva();
  }

  segnaRevocata(id: string) {
    const c = this.trova(id);
    if (!c) return;
    c.revocata = true;
    c.revocataIl = new Date().toISOString();
    this.salva();
  }
}
