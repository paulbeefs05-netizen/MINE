/**
 * Installazione dei contratti di MINE sulla rete di prova.
 * Usa gli artefatti compilati da Hardhat ("npm run compila").
 */
import fs from "node:fs";
import path from "node:path";
import { ContractFactory, type Signer } from "ethers";
import { CARTELLA_ARTEFATTI, CHAIN_ID } from "./config.ts";
import { account, provider, type Deployment } from "./catena.ts";

export function leggiArtefatto(nome: string, sottocartella = "") {
  const file = path.join(CARTELLA_ARTEFATTI, sottocartella, `${nome}.sol`, `${nome}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(`Artefatto ${nome} non trovato: esegui prima "npm run compila".`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as { abi: unknown[]; bytecode: string };
}

/** Installa un contratto. Passare sempre lo stesso firmatario evita conflitti di nonce. */
export async function installaContratto(nome: string, firmatario: Signer, args: unknown[] = [], sottocartella = "") {
  const art = leggiArtefatto(nome, sottocartella);
  const factory = new ContractFactory(art.abi as never, art.bytecode, firmatario);
  const contratto = await factory.deploy(...args);
  await contratto.waitForDeployment();
  return contratto;
}

export interface OpzioniDeploy {
  rpcUrl: string;
  chiaveDeployer: string;
  entiDiAccreditamento: string[];
}

export async function installaMine(o: OpzioniDeploy): Promise<Deployment> {
  const deployer = account(o.chiaveDeployer, o.rpcUrl);
  const registro = await installaContratto("IssuerRegistry", deployer, [o.entiDiAccreditamento]);
  const liste = await installaContratto("StatusListRegistry", deployer);
  const rete = await provider(o.rpcUrl).getNetwork();
  return {
    chainId: Number(rete.chainId ?? CHAIN_ID),
    issuerRegistry: (await registro.getAddress()).toLowerCase(),
    statusListRegistry: (await liste.getAddress()).toLowerCase(),
    accreditationBodies: o.entiDiAccreditamento,
    deployedAt: new Date().toISOString(),
  };
}
