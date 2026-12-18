/** npm run emittente: avvia il servizio dell'emittente della demo. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHIAVE, EMITTENTE_DEMO, PORTE, RPC_URL, URL_DEFAULT } from "@mine/common/config";
import { leggiDeployment } from "@mine/common/catena";
import { avviaEmittente } from "./app.ts";

const cartellaDati = process.env.MINE_DATI_EMITTENTE ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");

const s = await avviaEmittente({
  rpcUrl: RPC_URL,
  deployment: leggiDeployment(),
  chiaveAccount: CHIAVE.emittente,
  identita: { did: EMITTENTE_DEMO.did, nome: EMITTENTE_DEMO.nome, paese: EMITTENTE_DEMO.paese },
  cartellaDati,
  porta: PORTE.emittente,
  urlWalletPredefinito: URL_DEFAULT.wallet,
});
console.log(`Emittente "${EMITTENTE_DEMO.nome}" in ascolto su ${s.url}`);
