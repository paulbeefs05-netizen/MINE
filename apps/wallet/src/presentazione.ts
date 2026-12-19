/**
 * Presentazione con divulgazione selettiva (attività 3.4, RF10).
 *
 * Il titolare sceglie quali campi mostrare; il wallet costruisce un SD-JWT con
 * le sole divulgazioni scelte e lo lega alla richiesta con un Key Binding JWT
 * firmato dalla chiave del titolare (audience = verificatore, nonce della
 * richiesta). Al verificatore arriva solo la presentazione: la chiave privata
 * non lascia mai il wallet (RNF5).
 */
import { firmatore } from "@mine/common/chiavi";
import { framePresentazione } from "@mine/common/credenziale";
import { istanzaSdJwt } from "@mine/common/sdjwt";
import type { EsitoVerifica, RichiestaPresentazione, RispostaPresentazione } from "@mine/common/tipi";
import { ErroreRichiesta } from "@mine/common/web";
import { Portafoglio } from "./portafoglio.ts";

export async function leggiRichiesta(uri: string): Promise<RichiestaPresentazione> {
  let r: Response;
  try {
    r = await fetch(uri);
  } catch {
    throw new ErroreRichiesta(`Verificatore non raggiungibile: ${uri}`);
  }
  if (!r.ok) throw new ErroreRichiesta("Richiesta di presentazione non trovata o scaduta", [], r.status === 404 ? 404 : 400);
  const richiesta = (await r.json()) as RichiestaPresentazione;
  if (!richiesta.nonce || !richiesta.client_id || !richiesta.response_uri || !Array.isArray(richiesta.campi)) {
    throw new ErroreRichiesta("Richiesta di presentazione non valida");
  }
  return richiesta;
}

export class PortafoglioConPresentazione extends Portafoglio {
  /** Costruisce la presentazione dei soli campi scelti. */
  async creaPresentazione(idCredenziale: string, campi: string[], richiesta: Pick<RichiestaPresentazione, "client_id" | "nonce">) {
    const c = this.archivio.credenziale(idCredenziale);
    if (!c) throw new ErroreRichiesta("Credenziale non trovata", [], 404);
    const vista = await this.vista(c.id, c.credenziale);
    const nonDivulgabili = campi.filter((k) => !vista.divulgabili.includes(k));
    if (nonDivulgabili.length) throw new ErroreRichiesta("Campi non presenti nella credenziale", nonDivulgabili);

    const sd = istanzaSdJwt({ kbSigner: firmatore(this.chiavi.privata) });
    return sd.present(c.credenziale, framePresentazione(campi), {
      kb: { payload: { aud: richiesta.client_id, nonce: richiesta.nonce, iat: Math.floor(Date.now() / 1000) } },
    });
  }

  /** Legge la richiesta, crea la presentazione e la invia al verificatore. */
  async presenta(idCredenziale: string, uriRichiesta: string, campi: string[]): Promise<EsitoVerifica> {
    const richiesta = await leggiRichiesta(uriRichiesta);
    const presentazione = await this.creaPresentazione(idCredenziale, campi, richiesta);
    const messaggio: RispostaPresentazione = { presentazione };
    let r: Response;
    try {
      r = await fetch(richiesta.response_uri, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(messaggio),
      });
    } catch {
      throw new ErroreRichiesta("Impossibile inviare la presentazione al verificatore");
    }
    const corpo = (await r.json()) as EsitoVerifica & { errore?: string };
    if (!r.ok) throw new ErroreRichiesta(corpo.errore ?? `Il verificatore ha risposto ${r.status}`);
    return corpo;
  }
}
