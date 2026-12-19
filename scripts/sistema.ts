/**
 * Avvio dell'intero sistema in un solo processo (attività 3.6): rete di prova,
 * contratti, ente, emittente, wallet e verificatore. Lo usano "npm run avvia",
 * lo scenario dimostrativo, i test di integrazione e le misure.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Wallet } from "ethers";
import { CHIAVE, EMITTENTE_DEMO, VERIFICATORE_DEMO } from "@mine/common/config";
import { scriviDeployment, type Deployment } from "@mine/common/catena";
import { installaMine } from "@mine/common/deploy";
import { avviaNodo, compilaContratti, nodoAttivo, type NodoLocale } from "@mine/common/rete-locale";
import { avviaEnte } from "@mine/ente/app";
import { avviaEmittente } from "@mine/emittente/app";
import { avviaWallet } from "@mine/wallet/app";
import { avviaVerificatore } from "@mine/verificatore/app";

export interface OpzioniSistema {
  /** Porta del nodo; se c'è già un nodo su rpcUrl si usa quello */
  portaNodo?: number;
  rpcUrl?: string;
  /** Porte dei servizi; 0 = porta libera scelta dal sistema */
  porte?: { ente: number; emittente: number; wallet: number; verificatore: number };
  /** Cartella dei dati; se manca si usa una cartella temporanea */
  cartellaDati?: string;
  /** Registra subito l'emittente della demo nel registro */
  accreditaEmittente?: boolean;
  /** File in cui scrivere gli indirizzi dei contratti */
  fileDeploy?: string;
  compila?: boolean;
  silenzioso?: boolean;
}

export async function avviaSistema(o: OpzioniSistema = {}) {
  const log = (...a: unknown[]) => !o.silenzioso && console.log(...a);
  const porte = o.porte ?? { ente: 0, emittente: 0, wallet: 0, verificatore: 0 };
  const cartellaDati = o.cartellaDati ?? fs.mkdtempSync(path.join(os.tmpdir(), "mine-"));

  if (o.compila) await compilaContratti();

  let nodo: NodoLocale | undefined;
  let rpcUrl = o.rpcUrl ?? `http://127.0.0.1:${o.portaNodo ?? 8545}`;
  if (!(await nodoAttivo(rpcUrl))) {
    log("Avvio della rete di prova locale…");
    nodo = await avviaNodo(o.portaNodo ?? Number(new URL(rpcUrl).port || 8545));
    rpcUrl = nodo.rpcUrl;
  }

  const ente = new Wallet(CHIAVE.ente).address;
  const deployment: Deployment = await installaMine({ rpcUrl, chiaveDeployer: CHIAVE.deployer, entiDiAccreditamento: [ente] });
  if (o.fileDeploy) scriviDeployment(deployment, o.fileDeploy);
  log("Contratti installati:", deployment.issuerRegistry, deployment.statusListRegistry);

  // Il wallet parte per primo, perché emittente e verificatore devono conoscerne l'indirizzo.
  const wallet = await avviaWallet({ cartellaDati: path.join(cartellaDati, "wallet"), porta: porte.wallet });
  const emittente = await avviaEmittente({
    rpcUrl,
    deployment,
    chiaveAccount: CHIAVE.emittente,
    identita: { did: EMITTENTE_DEMO.did, nome: EMITTENTE_DEMO.nome, paese: EMITTENTE_DEMO.paese },
    cartellaDati: path.join(cartellaDati, "emittente"),
    porta: porte.emittente,
    urlWalletPredefinito: wallet.url,
  });
  const enteApp = await avviaEnte({ rpcUrl, deployment, chiaveEnte: CHIAVE.ente, porta: porte.ente, urlEmittentePredefinito: emittente.url });
  const verificatore = await avviaVerificatore({
    rpcUrl,
    deployment,
    nome: VERIFICATORE_DEMO.nome,
    porta: porte.verificatore,
    urlWalletPredefinito: wallet.url,
  });

  if (o.accreditaEmittente) {
    const d = emittente.servizio.datiAccreditamento();
    await enteApp.registro.registra(d.did, d.nome, d.publicKeyJwk, d.account);
    log(`Emittente "${d.nome}" accreditato nel registro`);
  }

  return {
    rpcUrl,
    deployment,
    cartellaDati,
    ente: enteApp,
    emittente,
    wallet,
    verificatore,
    async ferma() {
      await Promise.all([enteApp.chiudi(), emittente.chiudi(), wallet.chiudi(), verificatore.chiudi()]);
      await nodo?.ferma();
    },
  };
}

export type Sistema = Awaited<ReturnType<typeof avviaSistema>>;
