/**
 * Servizio dell'emittente (attività 3.3): rilascia micro-credenziali SD-JWT (RF4)
 * e le revoca con la lista di stato sulla catena (RF8).
 */
import crypto from "node:crypto";
import path from "node:path";
import { Wallet } from "ethers";
import { account, type Deployment } from "@mine/common/catena";
import { caricaOCreaChiavi, firmatore, type CoppiaChiavi } from "@mine/common/chiavi";
import { costruisciPayload, frameDivulgazione, normalizzaDati, validaDati } from "@mine/common/credenziale";
import { ClientListeDiStato, DIMENSIONE_MINIMA, uriLista } from "@mine/common/lista-di-stato";
import { ClientRegistro } from "@mine/common/registro";
import { istanzaSdJwt, TIPO_CREDENZIALE } from "@mine/common/sdjwt";
import { ErroreRichiesta } from "@mine/common/web";
import type { CredenzialeEmessa, DatiAccreditamento, JwkPubblica, OffertaCredenziale } from "@mine/common/tipi";
import { ArchivioEmittente } from "./archivio.ts";

export interface OpzioniEmittente {
  rpcUrl: string;
  deployment: Deployment;
  /** Chiave dell'account che possiede le liste di stato */
  chiaveAccount: string;
  identita: { did: string; nome: string; paese: string };
  cartellaDati: string;
}

export class ServizioEmittente {
  private constructor(
    readonly opzioni: OpzioniEmittente,
    private readonly chiavi: CoppiaChiavi,
    private readonly archivio: ArchivioEmittente,
    private readonly liste: ClientListeDiStato,
    private readonly registro: ClientRegistro,
    readonly indirizzo: string,
  ) {}

  static async avvia(o: OpzioniEmittente): Promise<ServizioEmittente> {
    const chiavi = caricaOCreaChiavi(path.join(o.cartellaDati, "chiavi.json"));
    const archivio = new ArchivioEmittente(path.join(o.cartellaDati, "archivio.json"));
    const firmatario = account(o.chiaveAccount, o.rpcUrl);
    const liste = new ClientListeDiStato(o.deployment.statusListRegistry, firmatario);
    const registro = new ClientRegistro(o.deployment.issuerRegistry, firmatario);
    const indirizzo = new Wallet(o.chiaveAccount).address;
    const s = new ServizioEmittente(o, chiavi, archivio, liste, registro, indirizzo);
    await s.preparaLista();
    return s;
  }

  /** Crea la lista di stato alla prima esecuzione, o se quella salvata non è più sulla catena. */
  private async preparaLista() {
    const salvata = this.archivio.listId;
    if (salvata !== undefined) {
      const info = await this.liste.leggiLista(salvata);
      if (info && info.proprietario.toLowerCase() === this.indirizzo.toLowerCase()) return;
    }
    const listId = await this.liste.creaLista(DIMENSIONE_MINIMA);
    this.archivio.impostaLista(listId, DIMENSIONE_MINIMA);
  }

  get uriLista(): string {
    return uriLista(this.opzioni.deployment.chainId, this.opzioni.deployment.statusListRegistry, this.archivio.listId!);
  }

  /** Dati da comunicare all'ente di accreditamento. */
  datiAccreditamento(): DatiAccreditamento {
    return {
      did: this.opzioni.identita.did,
      nome: this.opzioni.identita.nome,
      account: this.indirizzo,
      publicKeyJwk: this.chiavi.pubblica,
    };
  }

  async info() {
    return {
      ...this.datiAccreditamento(),
      accreditato: await this.registro.isAccreditato(this.opzioni.identita.did),
      listId: this.archivio.listId,
      uriLista: this.uriLista,
    };
  }

  elenco(): CredenzialeEmessa[] {
    return this.archivio.elenco();
  }

  /** Sceglie una posizione libera a caso, così la posizione non rivela l'ordine di rilascio. */
  private scegliIndice(): number {
    const listId = this.archivio.listId!;
    const usati = this.archivio.indiciUsati(listId);
    const dimensione = this.archivio.dimensioneLista ?? DIMENSIONE_MINIMA;
    if (usati.size >= dimensione) throw new Error("Lista di stato piena");
    let indice: number;
    do indice = crypto.randomInt(0, dimensione);
    while (usati.has(indice));
    return indice;
  }

  /** Firma una credenziale per la chiave del titolare indicata. */
  async firma(datiGrezzi: Record<string, unknown>, chiaveTitolare: JwkPubblica) {
    const dati = normalizzaDati(datiGrezzi);
    const errori = validaDati(dati);
    if (errori.length) throw new ErroreRichiesta("Dati della credenziale non validi", errori);

    const indice = this.scegliIndice();
    const payload = costruisciPayload({
      emittente: this.opzioni.identita,
      dati,
      stato: { uriLista: this.uriLista, indice },
      chiaveTitolare,
    });
    const sd = istanzaSdJwt({ signer: firmatore(this.chiavi.privata) });
    const credenziale = await sd.issue(payload, frameDivulgazione(dati), {
      header: { typ: TIPO_CREDENZIALE, kid: `${this.opzioni.identita.did}#chiave-1`, jwk: this.chiavi.pubblica },
    });
    const record: CredenzialeEmessa = {
      id: crypto.randomUUID(),
      titolare: `${dati.givenName} ${dati.familyName}`,
      titolo: dati.title,
      emessaIl: payload.validFrom,
      listId: this.archivio.listId!,
      indice,
      revocata: false,
    };
    this.archivio.aggiungi(record);
    return { record, credenziale };
  }

  /**
   * RF4: rilascia una credenziale al wallet indicato. Il wallet comunica la
   * chiave pubblica del titolare e riceve la credenziale come offerta (RF9).
   */
  async rilascia(datiGrezzi: Record<string, unknown>, urlWallet: string): Promise<CredenzialeEmessa> {
    const base = urlWallet.replace(/\/+$/, "");
    let chiaveTitolare: JwkPubblica;
    try {
      const r = await fetch(`${base}/api/titolare/chiave`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      chiaveTitolare = ((await r.json()) as { chiave: JwkPubblica }).chiave;
    } catch (e) {
      throw new ErroreRichiesta(`Wallet non raggiungibile all'indirizzo ${base}`, [String((e as Error).message)]);
    }
    const { record, credenziale } = await this.firma(datiGrezzi, chiaveTitolare);
    const offerta: OffertaCredenziale = { credenziale, emittente: this.opzioni.identita.nome };
    const r = await fetch(`${base}/api/offerte`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(offerta),
    });
    if (!r.ok) throw new ErroreRichiesta("Il wallet ha rifiutato la credenziale", [await r.text()]);
    return record;
  }

  /** RF8: revoca definitiva della credenziale. */
  async revoca(id: string): Promise<CredenzialeEmessa> {
    const c = this.archivio.trova(id);
    if (!c) throw new ErroreRichiesta("Credenziale non trovata");
    if (c.revocata) throw new ErroreRichiesta("La credenziale è già revocata");
    await this.liste.revoca(c.listId, c.indice);
    this.archivio.segnaRevocata(id);
    return this.archivio.trova(id)!;
  }
}
