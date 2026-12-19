/**
 * API e pagine del wallet del titolare.
 *
 *   GET  /api/titolare/chiave           chiave pubblica del titolare (per l'emittente)
 *   POST /api/offerte                   l'emittente consegna una credenziale
 *   GET  /api/offerte                   credenziali in attesa di essere accettate
 *   POST /api/offerte/:id/accetta       RF9: salva la credenziale
 *   POST /api/offerte/:id/rifiuta
 *   GET  /api/credenziali               credenziali salvate
 *   DELETE /api/credenziali/:id
 *   GET  /api/richiesta?uri=...         legge una richiesta di presentazione
 *   POST /api/presentazioni             RF10: { credenziale, richiesta, campi }
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ascolta, creaAppWeb, ErroreRichiesta, gestisciErrori } from "@mine/common/web";
import { leggiRichiesta, PortafoglioConPresentazione } from "./presentazione.ts";

const PUBBLICA = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

export async function avviaWallet(o: { cartellaDati: string; porta: number }) {
  const wallet = new PortafoglioConPresentazione(o.cartellaDati);
  const app = creaAppWeb(PUBBLICA);

  app.get("/api/titolare/chiave", (_req, res) => {
    res.json({ chiave: wallet.chiavePubblica });
  });

  app.post("/api/offerte", async (req, res) => {
    res.status(201).json(await wallet.riceviOfferta(req.body));
  });

  app.get("/api/offerte", async (_req, res) => {
    res.json(await wallet.elencoOfferte());
  });

  app.post("/api/offerte/:id/accetta", async (req, res) => {
    res.json(await wallet.accettaOfferta(String(req.params.id)));
  });

  app.post("/api/offerte/:id/rifiuta", (req, res) => {
    wallet.rifiutaOfferta(String(req.params.id));
    res.status(204).end();
  });

  app.get("/api/credenziali", async (_req, res) => {
    res.json(await wallet.elencoCredenziali());
  });

  app.delete("/api/credenziali/:id", (req, res) => {
    wallet.eliminaCredenziale(String(req.params.id));
    res.status(204).end();
  });

  app.get("/api/richiesta", async (req, res) => {
    const uri = String(req.query.uri ?? "");
    if (!uri) throw new ErroreRichiesta("Indica l'indirizzo della richiesta");
    res.json(await leggiRichiesta(uri));
  });

  app.post("/api/presentazioni", async (req, res) => {
    const { credenziale, richiesta, campi } = (req.body ?? {}) as { credenziale?: string; richiesta?: string; campi?: string[] };
    if (!credenziale || !richiesta) throw new ErroreRichiesta("Indica la credenziale e la richiesta");
    if (!Array.isArray(campi) || campi.length === 0) throw new ErroreRichiesta("Scegli almeno un dato da mostrare");
    res.json(await wallet.presenta(credenziale, richiesta, campi));
  });

  gestisciErrori(app);
  const server = await ascolta(app, o.porta);
  return { ...server, wallet };
}
