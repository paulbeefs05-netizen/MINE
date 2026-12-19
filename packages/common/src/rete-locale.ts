/**
 * Avvio della rete di prova locale (attività 3.6): un nodo Hardhat lanciato come
 * processo figlio. Lo usano lo script di avvio, i test e le misure.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { RADICE } from "./config.ts";

const require = createRequire(import.meta.url);

export interface NodoLocale {
  rpcUrl: string;
  ferma: () => Promise<void>;
}

/** true se all'indirizzo risponde un nodo Ethereum. */
export async function nodoAttivo(rpcUrl: string): Promise<boolean> {
  try {
    const r = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      signal: AbortSignal.timeout(1500),
    });
    return r.ok;
  } catch {
    return false;
  }
}

function argomentiHardhat(): string[] {
  // MINE_HARDHAT_CONFIG permette di usare un file di configurazione diverso.
  return process.env.MINE_HARDHAT_CONFIG ? ["--config", process.env.MINE_HARDHAT_CONFIG] : [];
}

function cliHardhat(): string {
  return path.join(path.dirname(require.resolve("hardhat/package.json", { paths: [path.join(RADICE, "contracts")] })), "internal", "cli", "bootstrap.js");
}

/** Compila i contratti con Hardhat (necessario prima del deploy). */
export function compilaContratti(): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [cliHardhat(), ...argomentiHardhat(), "compile", "--quiet"], {
      cwd: path.join(RADICE, "contracts"),
      stdio: "inherit",
    });
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`Compilazione fallita (codice ${code})`))));
  });
}

/** Avvia un nodo Hardhat sulla porta indicata e attende che risponda. */
export async function avviaNodo(porta = 8545): Promise<NodoLocale> {
  const rpcUrl = `http://127.0.0.1:${porta}`;
  if (await nodoAttivo(rpcUrl)) throw new Error(`Sulla porta ${porta} c'è già un nodo attivo`);
  const processo: ChildProcess = spawn(
    process.execPath,
    [cliHardhat(), ...argomentiHardhat(), "node", "--hostname", "127.0.0.1", "--port", String(porta)],
    { cwd: path.join(RADICE, "contracts"), stdio: ["ignore", "ignore", "pipe"] },
  );
  let errori = "";
  processo.stderr?.on("data", (d) => (errori += String(d)));
  // Se il processo principale termina (anche per un errore), il nodo non deve restare acceso.
  const chiudiNodo = () => processo.kill();
  process.once("exit", chiudiNodo);
  processo.once("exit", () => process.off("exit", chiudiNodo));

  const limite = Date.now() + 60_000;
  while (Date.now() < limite) {
    if (processo.exitCode !== null) throw new Error(`Il nodo Hardhat si è chiuso: ${errori}`);
    if (await nodoAttivo(rpcUrl)) {
      return {
        rpcUrl,
        ferma: () =>
          new Promise<void>((resolve) => {
            if (processo.exitCode !== null) return resolve();
            processo.once("exit", () => resolve());
            processo.kill();
          }),
      };
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  processo.kill();
  throw new Error("Il nodo Hardhat non risponde dopo 60 secondi");
}
