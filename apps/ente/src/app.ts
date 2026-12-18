/**
 * API e pagine dell'ente di accreditamento (attività 3.1).
 *
 *   GET  /api/info                 indirizzo dell'ente e del registro
 *   GET  /api/emittenti            emittenti nel registro
 *   POST /api/emittenti            RF1: registra un emittente { did, nome, account, publicKeyJwk }
 *   POST /api/emittenti/revoca     RF2: revoca un accreditamento { did }
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Wallet, isAddress } from "ethers";
import { account, type Deployment } from "@mine/common/catena";
import { ClientRegistro } from "@mine/common/registro";
import type { DatiAccreditamento, JwkPubblica } from "@mine/common/tipi";
import { ascolta, creaAppWeb, ErroreRichiesta, gestisciErrori } from "@mine/common/web";

const PUBBLICA = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

export interface OpzioniEnte {
  rpcUrl: string;
  deployment: Deployment;
  chiaveEnte: string;
  porta: number;
  urlEmittentePredefinito?: string;
}

function leggiChiave(valore: unknown): JwkPubblica {
  let jwk: unknown = valore;
  if (typeof valore === "string") {
    try {
      jwk = JSON.parse(valore);
    } catch {
      throw new ErroreRichiesta("La chiave pubblica deve essere un JWK in formato JSON");
    }
  }
  const k = jwk as Partial<JwkPubblica>;
  if (k?.kty !== "EC" || k.crv !== "P-256" || !k.x || !k.y) {
    throw new ErroreRichiesta("La chiave pubblica deve essere un JWK EC sulla curva P-256");
  }
  return { kty: "EC", crv: "P-256", x: k.x, y: k.y };
}

export async function avviaEnte(o: OpzioniEnte) {
  const firmatario = account(o.chiaveEnte, o.rpcUrl);
  const registro = new ClientRegistro(o.deployment.issuerRegistry, firmatario);
  const indirizzoEnte = new Wallet(o.chiaveEnte).address;
  const app = creaAppWeb(PUBBLICA);

  app.get("/api/info", async (_req, res) => {
    res.json({
      ente: indirizzoEnte,
      registro: o.deployment.issuerRegistry,
      autorizzato: await registro.isEnte(indirizzoEnte),
      urlEmittente: o.urlEmittentePredefinito,
    });
  });

  app.get("/api/emittenti", async (_req, res) => {
    const elenco = await registro.elenco();
    res.json(elenco.map((e) => ({ ...e, concessoDaQuestoEnte: e.accreditatoDa.toLowerCase() === indirizzoEnte.toLowerCase() })));
  });

  app.post("/api/emittenti", async (req, res) => {
    const d = (req.body ?? {}) as Partial<DatiAccreditamento>;
    const did = String(d.did ?? "").trim();
    const nome = String(d.nome ?? "").trim();
    const indirizzo = String(d.account ?? "").trim();
    if (!/^did:[a-z0-9]+:.+/.test(did)) throw new ErroreRichiesta("Il DID non è valido (es. did:web:universita.example)");
    if (!nome) throw new ErroreRichiesta("Indica il nome dell'emittente");
    if (!isAddress(indirizzo)) throw new ErroreRichiesta("L'indirizzo dell'account non è valido");
    const chiave = leggiChiave(d.publicKeyJwk);
    try {
      const tx = await registro.registra(did, nome, chiave, indirizzo);
      res.status(201).json({ did, transazione: tx });
    } catch (e) {
      throw new ErroreRichiesta((e as Error).message);
    }
  });

  /** Legge i dati per l'accreditamento dalla pagina dell'emittente, per non doverli copiare a mano. */
  app.get("/api/importa", async (req, res) => {
    const url = String(req.query.url ?? o.urlEmittentePredefinito ?? "").replace(/\/+$/, "");
    if (!url) throw new ErroreRichiesta("Indica l'indirizzo del servizio dell'emittente");
    try {
      const r = await fetch(`${url}/api/info`, { signal: AbortSignal.timeout(3000) });
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as DatiAccreditamento;
      res.json({ did: d.did, nome: d.nome, account: d.account, publicKeyJwk: d.publicKeyJwk });
    } catch {
      throw new ErroreRichiesta(`Servizio dell'emittente non raggiungibile: ${url}`);
    }
  });

  app.post("/api/emittenti/revoca", async (req, res) => {
    const did = String((req.body ?? {}).did ?? "").trim();
    if (!did) throw new ErroreRichiesta("Indica il DID dell'emittente");
    try {
      res.json({ did, transazione: await registro.revoca(did) });
    } catch (e) {
      throw new ErroreRichiesta((e as Error).message);
    }
  });

  gestisciErrori(app);
  const server = await ascolta(app, o.porta);
  return { ...server, registro, indirizzoEnte };
}
