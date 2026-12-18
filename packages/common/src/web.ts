/**
 * Funzioni comuni ai server web dei componenti (pagine statiche, errori, avvio).
 */
import http from "node:http";
import path from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { RADICE } from "./config.ts";

/** Errore dovuto a una richiesta non valida: diventa una risposta HTTP 400. */
export class ErroreRichiesta extends Error {
  readonly stato: number = 400;
  constructor(messaggio: string, readonly dettagli: string[] = [], stato = 400) {
    super(messaggio);
    this.stato = stato;
  }
}

export const CARTELLA_STATICA_COMUNE = path.join(RADICE, "packages", "common", "static");

/** Crea un'app Express con JSON, foglio di stile comune e pagine del componente. */
export function creaAppWeb(cartellaPubblica: string): Express {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use("/static", express.static(CARTELLA_STATICA_COMUNE));
  app.use(express.static(cartellaPubblica));
  return app;
}

/** Gestore finale degli errori: restituisce sempre un JSON leggibile dalle pagine. */
export function gestisciErrori(app: Express) {
  app.use((err: Error & { dettagli?: string[]; stato?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const stato = err.stato ?? 500;
    res.status(stato).json({ errore: err.message, dettagli: err.dettagli ?? [] });
  });
}

export interface ServerAvviato {
  url: string;
  porta: number;
  chiudi: () => Promise<void>;
}

/** Avvia il server; con porta 0 il sistema sceglie una porta libera (usato nei test). */
export function ascolta(app: Express, porta: number, host = "127.0.0.1"): Promise<ServerAvviato> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.on("error", reject);
    server.listen(porta, host, () => {
      const indirizzo = server.address();
      const p = typeof indirizzo === "object" && indirizzo ? indirizzo.port : porta;
      resolve({
        url: `http://localhost:${p}`,
        porta: p,
        chiudi: () =>
          new Promise<void>((ok) => {
            server.closeAllConnections();
            server.close(() => ok());
          }),
      });
    });
  });
}
