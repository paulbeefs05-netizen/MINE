/**
 * API e pagine del verificatore.
 *
 *   GET  /api/info                      nome, campi disponibili, wallet predefinito
 *   POST /api/richieste                 RF12: crea una richiesta { campi, scopo }
 *   GET  /api/richieste/:id             la richiesta, letta dal wallet
 *   POST /api/richieste/:id/risposta    il wallet invia la presentazione (una sola per richiesta)
 *   GET  /api/richieste/:id/esito       esito della verifica (RF14, RF15)
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Request } from "express";
import { provider, type Deployment } from "@mine/common/catena";
import { ClientListeDiStato } from "@mine/common/lista-di-stato";
import { ClientRegistro } from "@mine/common/registro";
import { CAMPI, type RispostaPresentazione } from "@mine/common/tipi";
import { ascolta, creaAppWeb, ErroreRichiesta, gestisciErrori } from "@mine/common/web";
import { ArchivioRichieste } from "./richieste.ts";
import { verificaPresentazione, type ContestoVerifica } from "./verifica.ts";

const PUBBLICA = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

export interface OpzioniVerificatore {
  rpcUrl: string;
  deployment: Deployment;
  nome: string;
  porta: number;
  urlWalletPredefinito: string;
  /** Indirizzo pubblico del verificatore; se manca si usa quello della richiesta HTTP */
  urlPubblico?: string;
}

/** Contesto di sola lettura sulla catena: il verificatore non firma transazioni. */
export function contestoVerifica(rpcUrl: string, deployment: Deployment): ContestoVerifica {
  const p = provider(rpcUrl);
  return {
    deployment,
    registro: new ClientRegistro(deployment.issuerRegistry, p),
    liste: new ClientListeDiStato(deployment.statusListRegistry, p),
  };
}

export async function avviaVerificatore(o: OpzioniVerificatore) {
  const ctx = contestoVerifica(o.rpcUrl, o.deployment);
  const richieste = new ArchivioRichieste(o.nome);
  const app = creaAppWeb(PUBBLICA);
  const base = (req: Request) => o.urlPubblico ?? `${req.protocol}://${req.get("host")}`;

  app.get("/api/info", (_req, res) => {
    res.json({ nome: o.nome, campi: CAMPI, walletPredefinito: o.urlWalletPredefinito });
  });

  app.post("/api/richieste", (req, res) => {
    const { campi, scopo } = (req.body ?? {}) as { campi?: string[]; scopo?: string };
    const richiesta = richieste.crea(base(req), Array.isArray(campi) ? campi : [], scopo ?? "");
    const uri = `${base(req)}/api/richieste/${richiesta.id}`;
    res.status(201).json({
      richiesta,
      request_uri: uri,
      link_wallet: `${o.urlWalletPredefinito}/#presenta?richiesta=${encodeURIComponent(uri)}`,
    });
  });

  app.get("/api/richieste/:id", (req, res) => {
    res.json(richieste.leggi(String(req.params.id)).richiesta);
  });

  app.post("/api/richieste/:id/risposta", async (req, res) => {
    const { presentazione } = (req.body ?? {}) as Partial<RispostaPresentazione>;
    if (!presentazione || typeof presentazione !== "string") throw new ErroreRichiesta("Presentazione mancante");
    // prenota() viene prima di ogni attesa: una seconda presentazione riceve subito 409.
    const voce = richieste.prenota(String(req.params.id));
    const esito = await verificaPresentazione(
      presentazione,
      { nonce: voce.richiesta.nonce, audience: voce.richiesta.client_id, campiRichiesti: voce.richiesta.campi },
      ctx,
    );
    richieste.registraEsito(voce.richiesta.id, esito);
    res.json(esito);
  });

  app.get("/api/richieste/:id/esito", (req, res) => {
    const v = richieste.leggi(String(req.params.id));
    res.json(v.esito ? { stato: "completata", esito: v.esito, richiesta: v.richiesta } : { stato: "in attesa", richiesta: v.richiesta });
  });

  gestisciErrori(app);
  const server = await ascolta(app, o.porta);
  return { ...server, ctx };
}
