/** npm run ente: avvia l'applicazione dell'ente di accreditamento della demo. */
import { CHIAVE, PORTE, RPC_URL, URL_DEFAULT } from "@mine/common/config";
import { leggiDeployment } from "@mine/common/catena";
import { avviaEnte } from "./app.ts";

const s = await avviaEnte({
  rpcUrl: RPC_URL,
  deployment: leggiDeployment(),
  chiaveEnte: CHIAVE.ente,
  porta: PORTE.ente,
  urlEmittentePredefinito: URL_DEFAULT.emittente,
});
console.log(`Ente di accreditamento (${s.indirizzoEnte}) in ascolto su ${s.url}`);
