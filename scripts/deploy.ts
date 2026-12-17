/**
 * npm run deploy: installa registro e liste di stato sulla rete di prova e
 * scrive gli indirizzi in contracts/deployments/localhost.json.
 */
import { Wallet } from "ethers";
import { CHIAVE, FILE_DEPLOY, RPC_URL } from "@mine/common/config";
import { scriviDeployment } from "@mine/common/catena";
import { installaMine } from "@mine/common/deploy";

const ente = new Wallet(CHIAVE.ente).address;
const d = await installaMine({ rpcUrl: RPC_URL, chiaveDeployer: CHIAVE.deployer, entiDiAccreditamento: [ente] });
scriviDeployment(d, FILE_DEPLOY);
console.log("Contratti installati sulla rete", d.chainId);
console.log("  Registro degli emittenti:", d.issuerRegistry);
console.log("  Liste di stato:          ", d.statusListRegistry);
console.log("  Ente di accreditamento:  ", ente);
console.log("Indirizzi salvati in", FILE_DEPLOY);
