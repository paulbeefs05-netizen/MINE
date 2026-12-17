/**
 * Configurazione comune: porte, rete di prova e account della demo (attività 2.2 e 2.3).
 * Ogni valore si può cambiare con una variabile d'ambiente.
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import { HDNodeWallet } from "ethers";

/** Cartella principale del repository. */
export const RADICE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

export const PORTE = {
  ente: Number(process.env.MINE_PORTA_ENTE ?? 3001),
  emittente: Number(process.env.MINE_PORTA_EMITTENTE ?? 3002),
  wallet: Number(process.env.MINE_PORTA_WALLET ?? 3003),
  verificatore: Number(process.env.MINE_PORTA_VERIFICATORE ?? 3004),
};

export const URL_DEFAULT = {
  ente: process.env.MINE_URL_ENTE ?? `http://localhost:${PORTE.ente}`,
  emittente: process.env.MINE_URL_EMITTENTE ?? `http://localhost:${PORTE.emittente}`,
  wallet: process.env.MINE_URL_WALLET ?? `http://localhost:${PORTE.wallet}`,
  verificatore: process.env.MINE_URL_VERIFICATORE ?? `http://localhost:${PORTE.verificatore}`,
};

/** Rete di prova locale (RNF12): nodo Hardhat. */
export const RPC_URL = process.env.MINE_RPC_URL ?? "http://127.0.0.1:8545";
export const CHAIN_ID = Number(process.env.MINE_CHAIN_ID ?? 31337);

/** File in cui lo script di deploy scrive gli indirizzi dei contratti. */
export const FILE_DEPLOY =
  process.env.MINE_DEPLOYMENT ?? path.join(RADICE, "contracts", "deployments", "localhost.json");

/** Cartella degli artefatti compilati da Hardhat. */
export const CARTELLA_ARTEFATTI = path.join(RADICE, "contracts", "artifacts", "contracts");

/**
 * Account della demo, derivati dalla frase predefinita di Hardhat. Non hanno
 * alcun valore reale: servono solo sulla rete di prova locale.
 */
export const FRASE_DEMO = "test test test test test test test test test test test junk";
export const ACCOUNT = {
  deployer: 0,
  ente: 1,
  emittente: 2,
  emittenteNonAccreditato: 3,
  emittente2: 4,
} as const;

export function chiaveDemo(indice: number): string {
  return HDNodeWallet.fromPhrase(FRASE_DEMO, undefined, `m/44'/60'/0'/0/${indice}`).privateKey;
}

export const CHIAVE = {
  deployer: process.env.MINE_CHIAVE_DEPLOYER ?? chiaveDemo(ACCOUNT.deployer),
  ente: process.env.MINE_CHIAVE_ENTE ?? chiaveDemo(ACCOUNT.ente),
  emittente: process.env.MINE_CHIAVE_EMITTENTE ?? chiaveDemo(ACCOUNT.emittente),
};

/** Identità dell'emittente della demo (un'università immaginaria). */
export const EMITTENTE_DEMO = {
  did: process.env.MINE_DID_EMITTENTE ?? "did:web:universita-demo.example",
  nome: process.env.MINE_NOME_EMITTENTE ?? "Università degli Studi Demo",
  paese: "IT",
};

/** Identità del verificatore della demo. */
export const VERIFICATORE_DEMO = {
  nome: process.env.MINE_NOME_VERIFICATORE ?? "Azienda Demo S.p.A. – Ufficio del personale",
};
