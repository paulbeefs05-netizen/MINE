/** npm run verificatore: avvia l'applicazione del verificatore della demo. */
import { PORTE, RPC_URL, URL_DEFAULT, VERIFICATORE_DEMO } from "@mine/common/config";
import { leggiDeployment } from "@mine/common/catena";
import { avviaVerificatore } from "./app.ts";

const s = await avviaVerificatore({
  rpcUrl: RPC_URL,
  deployment: leggiDeployment(),
  nome: VERIFICATORE_DEMO.nome,
  porta: PORTE.verificatore,
  urlWalletPredefinito: URL_DEFAULT.wallet,
  urlPubblico: URL_DEFAULT.verificatore,
});
console.log(`Verificatore in ascolto su ${s.url}`);
