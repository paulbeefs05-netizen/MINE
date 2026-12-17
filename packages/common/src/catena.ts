/**
 * Accesso alla rete di prova: provider, account e indirizzi dei contratti.
 */
import fs from "node:fs";
import path from "node:path";
import { JsonRpcProvider, NonceManager, Wallet, Interface } from "ethers";
import { FILE_DEPLOY, RPC_URL } from "./config.ts";

export interface Deployment {
  chainId: number;
  issuerRegistry: string;
  statusListRegistry: string;
  accreditationBodies: string[];
  deployedAt: string;
}

const provider_ = new Map<string, JsonRpcProvider>();

export function provider(rpcUrl: string = RPC_URL): JsonRpcProvider {
  let p = provider_.get(rpcUrl);
  if (!p) {
    p = new JsonRpcProvider(rpcUrl, undefined, { staticNetwork: true, pollingInterval: 200 });
    provider_.set(rpcUrl, p);
  }
  return p;
}

/**
 * Account che firma le transazioni. NonceManager evita conflitti di nonce
 * quando lo stesso servizio invia più transazioni di seguito.
 */
export function account(chiavePrivata: string, rpcUrl: string = RPC_URL): NonceManager {
  return new NonceManager(new Wallet(chiavePrivata, provider(rpcUrl)));
}

export function leggiDeployment(file: string = FILE_DEPLOY): Deployment {
  if (!fs.existsSync(file)) {
    throw new Error(
      `File di deploy non trovato (${file}). Avvia il nodo con "npm run nodo" e poi esegui "npm run deploy".`,
    );
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as Deployment;
}

export function scriviDeployment(d: Deployment, file: string = FILE_DEPLOY): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(d, null, 2));
}

/**
 * Traduce gli errori personalizzati dei contratti in un messaggio leggibile.
 */
export function messaggioErrore(e: unknown, iface?: Interface, traduzioni: Record<string, string> = {}): string {
  const err = e as { data?: string; info?: { error?: { data?: string } }; shortMessage?: string; message?: string; revert?: { name: string } };
  const data = err?.data ?? err?.info?.error?.data;
  if (iface && typeof data === "string") {
    try {
      const parsed = iface.parseError(data);
      if (parsed) return traduzioni[parsed.name] ?? parsed.name;
    } catch {
      /* errore non riconosciuto */
    }
  }
  if (err?.revert?.name) return traduzioni[err.revert.name] ?? err.revert.name;
  return err?.shortMessage ?? err?.message ?? String(e);
}
