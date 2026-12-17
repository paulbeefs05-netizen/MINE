/**
 * Client delle liste di stato a bitstring (attività 3.2, RF8, RNF2, RNF6).
 *
 * Il contratto non permette di leggere una sola posizione: la lista si scarica
 * per intero con leggiLista e il bit si controlla in locale con leggiBit, così il
 * nodo a cui ci si collega non vede quale credenziale si sta verificando.
 */
import { gzipSync } from "node:zlib";
import { Contract, Interface, type ContractRunner } from "ethers";
import { messaggioErrore } from "./catena.ts";

export const DIMENSIONE_MINIMA = 131072; // 2^17 (RNF6)

export const ABI_LISTE = [
  "function MIN_SIZE() view returns (uint256)",
  "function listCount() view returns (uint256)",
  "function createList(uint256 size) returns (uint256)",
  "function revoke(uint256 listId, uint256 index)",
  "function revokeBatch(uint256 listId, uint256[] indexes)",
  "function getList(uint256 listId) view returns (tuple(address owner, uint256 size))",
  "function listsOf(address owner) view returns (uint256[])",
  "function getWords(uint256 listId, uint256 fromWord, uint256 count) view returns (uint256[])",
  "event StatusListCreated(uint256 indexed listId, address indexed owner, uint256 size)",
  "event CredentialsRevoked(uint256 indexed listId, uint256 count)",
  "error ListTooSmall(uint256 size)",
  "error SizeNotMultipleOf256(uint256 size)",
  "error UnknownList(uint256 listId)",
  "error NotListOwner(address caller, address owner)",
  "error IndexOutOfRange(uint256 index, uint256 size)",
] as const;

const INTERFACCIA = new Interface(ABI_LISTE);

const TRADUZIONI: Record<string, string> = {
  ListTooSmall: "La lista deve avere almeno 131.072 posizioni",
  SizeNotMultipleOf256: "La dimensione della lista deve essere un multiplo di 256",
  UnknownList: "Lista di stato inesistente",
  NotListOwner: "Solo l'emittente che ha creato la lista può modificarla",
  IndexOutOfRange: "Posizione fuori dalla lista",
};

export interface InfoLista {
  listId: number;
  proprietario: string;
  dimensione: number;
}

/**
 * Lista di stato scaricata dalla catena (classe ListaDiStato del modello). I bit
 * sono nell'ordine della W3C Bitstring Status List: la posizione 0 è il bit più a
 * sinistra del primo byte.
 */
export class ListaDiStato implements InfoLista {
  constructor(
    readonly listId: number,
    readonly proprietario: string,
    readonly dimensione: number,
    readonly bit: Uint8Array,
  ) {}

  /** true se il bit in posizione `indice` vale 1, cioè se la credenziale è revocata. */
  leggiBit(indice: number): boolean {
    if (!Number.isInteger(indice) || indice < 0 || indice >= this.dimensione) {
      throw new Error(TRADUZIONI.IndexOutOfRange);
    }
    return ((this.bit[indice >> 3] >> (7 - (indice & 7))) & 1) === 1;
  }
}

/** Parole da 256 bit lette in una sola chiamata: 1.024 parole = 262.144 posizioni. */
const PAROLE_PER_LETTURA = 1024;

export class ClientListeDiStato {
  readonly contratto: Contract;

  constructor(indirizzo: string, runner: ContractRunner) {
    this.contratto = new Contract(indirizzo, ABI_LISTE, runner);
  }

  private async esegui(fn: () => Promise<{ wait: () => Promise<unknown> }>) {
    try {
      const tx = await fn();
      return (await tx.wait()) as { hash: string; gasUsed: bigint; logs: { topics: string[]; data: string }[] };
    } catch (e) {
      throw new Error(messaggioErrore(e, INTERFACCIA, TRADUZIONI));
    }
  }

  /** Crea una lista di stato di cui il chiamante diventa proprietario. */
  async creaLista(dimensione: number = DIMENSIONE_MINIMA): Promise<number> {
    const ricevuta = await this.esegui(() => this.contratto.createList(dimensione));
    for (const log of ricevuta.logs) {
      try {
        const ev = INTERFACCIA.parseLog(log);
        if (ev?.name === "StatusListCreated") return Number(ev.args.listId);
      } catch {
        /* log di un altro contratto */
      }
    }
    throw new Error("Evento StatusListCreated non trovato");
  }

  /** RF8: revoca definitiva di una credenziale. */
  async revoca(listId: number, indice: number) {
    return this.esegui(() => this.contratto.revoke(listId, indice));
  }

  /** Revoca di più credenziali in una transazione (usata nella misura RNF8). */
  async revocaLotto(listId: number, indici: number[]) {
    const ordinati = [...indici].sort((a, b) => a - b);
    return this.esegui(() => this.contratto.revokeBatch(listId, ordinati));
  }

  /**
   * Scarica la lista per intero (proprietario, dimensione e tutti i bit), o
   * restituisce null se non esiste. Con 2^17 posizioni sono 16 KB in una chiamata.
   */
  async leggiLista(listId: number): Promise<ListaDiStato | null> {
    let proprietario: string;
    let dimensione: number;
    try {
      const l = await this.contratto.getList(listId);
      proprietario = l.owner as string;
      dimensione = Number(l.size);
    } catch (e) {
      if (messaggioErrore(e, INTERFACCIA) === "UnknownList") return null;
      throw e;
    }
    const parole = dimensione / 256;
    const bit = new Uint8Array(dimensione / 8);
    for (let da = 0; da < parole; da += PAROLE_PER_LETTURA) {
      const valori = (await this.contratto.getWords(listId, da, PAROLE_PER_LETTURA)) as bigint[];
      valori.forEach((v, k) => {
        if (v === 0n) return;
        for (let b = 0; b < 256; b++) {
          if ((v >> BigInt(b)) & 1n) {
            const indice = (da + k) * 256 + b;
            bit[indice >> 3] |= 0x80 >> (indice & 7);
          }
        }
      });
    }
    return new ListaDiStato(listId, proprietario, dimensione, bit);
  }

  async listeDi(proprietario: string): Promise<number[]> {
    return ((await this.contratto.listsOf(proprietario)) as bigint[]).map(Number);
  }

  /** Bitstring della lista nell'ordine della W3C Bitstring Status List. */
  async bitstring(listId: number): Promise<Uint8Array> {
    const lista = await this.leggiLista(listId);
    if (!lista) throw new Error(TRADUZIONI.UnknownList);
    return lista.bit;
  }
}

// ------------------------------------------------------------------ URI e formato W3C

/** URI che identifica una lista sulla catena: eip155:<chainId>:<contratto>/status-lists/<id>. */
export function uriLista(chainId: number, contratto: string, listId: number): string {
  return `eip155:${chainId}:${contratto.toLowerCase()}/status-lists/${listId}`;
}

export function leggiUriLista(uri: string): { chainId: number; contratto: string; listId: number } | null {
  const m = /^eip155:(\d+):(0x[0-9a-fA-F]{40})\/status-lists\/(\d+)$/.exec(uri);
  if (!m) return null;
  return { chainId: Number(m[1]), contratto: m[2].toLowerCase(), listId: Number(m[3]) };
}

/** Codifica la bitstring come encodedList (GZIP + base64url con prefisso multibase "u"). */
export function codificaListaW3C(bitstring: Uint8Array): string {
  return "u" + Buffer.from(gzipSync(bitstring)).toString("base64url");
}

/**
 * Costruisce la BitstringStatusListCredential (non firmata) che corrisponde alla
 * lista sulla catena, per controllarla con strumenti esterni (RNF15).
 */
export function credenzialeListaW3C(uri: string, emittente: string, bitstring: Uint8Array) {
  return {
    "@context": ["https://www.w3.org/ns/credentials/v2"],
    id: uri,
    type: ["VerifiableCredential", "BitstringStatusListCredential"],
    issuer: emittente,
    credentialSubject: {
      id: `${uri}#list`,
      type: "BitstringStatusList",
      statusPurpose: "revocation",
      encodedList: codificaListaW3C(bitstring),
    },
  };
}
