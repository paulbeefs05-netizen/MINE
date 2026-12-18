/**
 * API e pagine del servizio dell'emittente.
 *
 *   GET  /api/info                     dati per l'accreditamento e stato nel registro
 *   GET  /api/credenziali              credenziali emesse
 *   POST /api/credenziali              rilascia una credenziale { dati, wallet }
 *   POST /api/credenziali/:id/revoca   revoca una credenziale
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ascolta, creaAppWeb, ErroreRichiesta, gestisciErrori } from "@mine/common/web";
import { ServizioEmittente, type OpzioniEmittente } from "./servizio.ts";

const PUBBLICA = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

export async function avviaEmittente(o: OpzioniEmittente & { porta: number; urlWalletPredefinito: string }) {
  const servizio = await ServizioEmittente.avvia(o);
  const app = creaAppWeb(PUBBLICA);

  app.get("/api/info", async (_req, res) => {
    res.json({ ...(await servizio.info()), walletPredefinito: o.urlWalletPredefinito });
  });

  app.get("/api/credenziali", (_req, res) => {
    res.json(servizio.elenco());
  });

  app.post("/api/credenziali", async (req, res) => {
    const { dati, wallet } = (req.body ?? {}) as { dati?: Record<string, unknown>; wallet?: string };
    if (!dati) throw new ErroreRichiesta("Dati della credenziale mancanti");
    const record = await servizio.rilascia(dati, wallet || o.urlWalletPredefinito);
    res.status(201).json(record);
  });

  app.post("/api/credenziali/:id/revoca", async (req, res) => {
    res.json(await servizio.revoca(String(req.params.id)));
  });

  gestisciErrori(app);
  const server = await ascolta(app, o.porta);
  return { ...server, servizio };
}
