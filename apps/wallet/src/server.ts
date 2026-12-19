/** npm run wallet: avvia il wallet del titolare della demo. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PORTE } from "@mine/common/config";
import { avviaWallet } from "./app.ts";

const cartellaDati = process.env.MINE_DATI_WALLET ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");

const s = await avviaWallet({ cartellaDati, porta: PORTE.wallet });
console.log(`Wallet del titolare in ascolto su ${s.url}`);
