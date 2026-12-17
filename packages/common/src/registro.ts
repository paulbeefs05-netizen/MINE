/**
 * Client del registro degli emittenti fidati (attività 3.1, RF1, RF2).
 */
import { Contract, Interface, type ContractRunner } from "ethers";
import { messaggioErrore } from "./catena.ts";
import type { JwkPubblica } from "./tipi.ts";

export const ABI_REGISTRO = [
  "constructor(address[] bodies)",
  "function registerIssuer(string did, string name, string publicKeyJwk, address account)",
  "function revokeAccreditation(string did)",
  "function isAccreditationBody(address account) view returns (bool)",
  "function accreditationBodies() view returns (address[])",
  "function isAccredited(string did) view returns (bool)",
  "function getIssuer(string did) view returns (tuple(string did, string name, string publicKeyJwk, address account, address accreditedBy, uint64 accreditedAt, uint64 revokedAt))",
  "function didOfAccount(address account) view returns (string)",
  "function issuerCount() view returns (uint256)",
  "function issuerAt(uint256 index) view returns (tuple(string did, string name, string publicKeyJwk, address account, address accreditedBy, uint64 accreditedAt, uint64 revokedAt))",
  "event IssuerAccredited(bytes32 indexed didHash, string did, address indexed account, address indexed accreditedBy)",
  "event AccreditationRevoked(bytes32 indexed didHash, string did, address indexed revokedBy)",
  "error NotAccreditationBody(address caller)",
  "error AlreadyAccredited(string did)",
  "error AccountInUse(address account)",
  "error UnknownIssuer(string did)",
  "error NotGrantor(address caller, address grantor)",
  "error AlreadyRevoked(string did)",
  "error InvalidInput()",
] as const;

const INTERFACCIA = new Interface(ABI_REGISTRO);

const TRADUZIONI: Record<string, string> = {
  NotAccreditationBody: "Solo un ente di accreditamento registrato può modificare il registro",
  AlreadyAccredited: "L'emittente è già accreditato",
  AccountInUse: "L'indirizzo è già associato a un altro emittente accreditato",
  UnknownIssuer: "Emittente non presente nel registro",
  NotGrantor: "Solo l'ente che ha concesso l'accreditamento può revocarlo",
  AlreadyRevoked: "L'accreditamento è già stato revocato",
  InvalidInput: "Dati mancanti o non validi",
};

export interface EmittenteRegistrato {
  did: string;
  nome: string;
  publicKeyJwk: JwkPubblica;
  account: string;
  accreditatoDa: string;
  accreditatoIl: string;
  revocatoIl?: string;
  attivo: boolean;
}

type Tupla = {
  did: string;
  name: string;
  publicKeyJwk: string;
  account: string;
  accreditedBy: string;
  accreditedAt: bigint;
  revokedAt: bigint;
};

function converti(t: Tupla): EmittenteRegistrato {
  return {
    did: t.did,
    nome: t.name,
    publicKeyJwk: JSON.parse(t.publicKeyJwk) as JwkPubblica,
    account: t.account,
    accreditatoDa: t.accreditedBy,
    accreditatoIl: new Date(Number(t.accreditedAt) * 1000).toISOString(),
    revocatoIl: t.revokedAt === 0n ? undefined : new Date(Number(t.revokedAt) * 1000).toISOString(),
    attivo: t.revokedAt === 0n,
  };
}

export class ClientRegistro {
  readonly contratto: Contract;

  constructor(indirizzo: string, runner: ContractRunner) {
    this.contratto = new Contract(indirizzo, ABI_REGISTRO, runner);
  }

  /** RF1: registra un emittente. Deve essere chiamato da un ente di accreditamento. */
  async registra(did: string, nome: string, chiave: JwkPubblica, account: string): Promise<string> {
    try {
      const { kty, crv, x, y } = chiave;
      const tx = await this.contratto.registerIssuer(did, nome, JSON.stringify({ kty, crv, x, y }), account);
      const ricevuta = await tx.wait();
      return ricevuta.hash as string;
    } catch (e) {
      throw new Error(messaggioErrore(e, INTERFACCIA, TRADUZIONI));
    }
  }

  /** RF2: revoca un accreditamento concesso dallo stesso ente. */
  async revoca(did: string): Promise<string> {
    try {
      const tx = await this.contratto.revokeAccreditation(did);
      const ricevuta = await tx.wait();
      return ricevuta.hash as string;
    } catch (e) {
      throw new Error(messaggioErrore(e, INTERFACCIA, TRADUZIONI));
    }
  }

  async isAccreditato(did: string): Promise<boolean> {
    return (await this.contratto.isAccredited(did)) as boolean;
  }

  /** Restituisce l'emittente, o null se il DID non è mai stato registrato. */
  async leggi(did: string): Promise<EmittenteRegistrato | null> {
    try {
      return converti((await this.contratto.getIssuer(did)) as Tupla);
    } catch (e) {
      if (messaggioErrore(e, INTERFACCIA) === "UnknownIssuer") return null;
      throw e;
    }
  }

  async elenco(): Promise<EmittenteRegistrato[]> {
    const n = Number(await this.contratto.issuerCount());
    const risultato: EmittenteRegistrato[] = [];
    for (let i = 0; i < n; i++) risultato.push(converti((await this.contratto.issuerAt(i)) as Tupla));
    return risultato;
  }

  async entiDiAccreditamento(): Promise<string[]> {
    return [...((await this.contratto.accreditationBodies()) as string[])];
  }

  async isEnte(indirizzo: string): Promise<boolean> {
    return (await this.contratto.isAccreditationBody(indirizzo)) as boolean;
  }
}
