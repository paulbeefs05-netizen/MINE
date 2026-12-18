/**
 * Verifica di una presentazione in un solo passaggio (attività 3.5, RF13, RF14).
 *
 * I tre controlli usano solo la presentazione e la catena: il verificatore non
 * contatta mai l'emittente, quindi la credenziale resta verificabile anche se
 * l'emittente cessa l'attività (RNF9).
 *
 *   1. Firma: la firma dell'emittente è valida, le divulgazioni non sono state
 *      alterate e il Key Binding JWT prova che chi presenta possiede la chiave del
 *      titolare, per questa richiesta (nonce e audience).
 *   2. Accreditamento: il DID dell'emittente è accreditato nel registro e la
 *      chiave che ha firmato è quella registrata (RNF3).
 *   3. Stato: la lista di stato è sul contratto di MINE, appartiene all'emittente
 *      e il bit della credenziale non indica una revoca. La lista si scarica per
 *      intero e il bit si controlla in locale.
 */
import { performance } from "node:perf_hooks";
import type { Deployment } from "@mine/common/catena";
import { impronta, verificaFirma } from "@mine/common/chiavi";
import { ClientListeDiStato, leggiUriLista } from "@mine/common/lista-di-stato";
import { ClientRegistro, type EmittenteRegistrato } from "@mine/common/registro";
import { decodifica, istanzaSdJwt, TIPO_CREDENZIALE } from "@mine/common/sdjwt";
import type { CampoCredenziale, Controllo, EsitoVerifica, JwkPubblica, PayloadCredenziale } from "@mine/common/tipi";

export interface ContestoVerifica {
  deployment: Deployment;
  registro: ClientRegistro;
  liste: ClientListeDiStato;
}

export interface Attese {
  nonce: string;
  audience: string;
  campiRichiesti: CampoCredenziale[];
}

const ok = (dettaglio: string): Controllo => ({ superato: true, dettaglio });
const ko = (dettaglio: string): Controllo => ({ superato: false, dettaglio });

const MESSAGGI_SDJWT: [RegExp, string][] = [
  [/nonce/i, "La presentazione non risponde a questa richiesta (nonce diverso)"],
  [/aud/i, "La presentazione era destinata a un altro verificatore"],
  [/key ?binding.*(missing|not found)|kb.*missing/i, "Manca la prova di possesso della chiave del titolare"],
  [/sd_hash|kb.*signature|key binding.*signature/i, "La prova di possesso del titolare non è valida"],
  [/signature/i, "La firma dell'emittente non è valida"],
  [/digest|disclosure/i, "Le divulgazioni non corrispondono alla credenziale firmata"],
];

function spiegaErrore(e: unknown): string {
  const testo = (e as Error)?.message ?? String(e);
  for (const [re, msg] of MESSAGGI_SDJWT) if (re.test(testo)) return msg;
  return `Presentazione non valida (${testo})`;
}

async function controllaFirma(presentazione: string, attese: Attese) {
  let decodificata;
  try {
    decodificata = await decodifica(presentazione);
  } catch {
    return { controllo: ko("La presentazione non è un SD-JWT leggibile"), payload: undefined, chiave: undefined };
  }
  const { intestazione } = decodificata;
  if (intestazione.typ !== TIPO_CREDENZIALE) {
    return { controllo: ko(`Tipo di credenziale non supportato: ${String(intestazione.typ)}`), payload: decodificata.dati, chiave: undefined };
  }
  const chiave = intestazione.jwk as JwkPubblica | undefined;
  if (!chiave) return { controllo: ko("La credenziale non indica la chiave di firma"), payload: decodificata.dati, chiave: undefined };

  const sd = istanzaSdJwt({
    verifier: (dati, firma) => verificaFirma(chiave, dati, firma),
    kbVerifier: (dati, firma, payload) => {
      const cnf = (payload as PayloadCredenziale).cnf?.jwk;
      return !!cnf && verificaFirma(cnf, dati, firma);
    },
  });
  try {
    const r = await sd.verify(presentazione, {
      keyBindingNonce: attese.nonce,
      expectedKeyBindingAudience: attese.audience,
      allowedIssuerAlgorithms: ["ES256"],
      allowedKeyBindingAlgorithms: ["ES256"],
      keyBindingMaxAgeSeconds: 600,
    });
    if (!r.kb) return { controllo: ko("Manca la prova di possesso della chiave del titolare"), payload: decodificata.dati, chiave };
    return {
      controllo: ok("Firma dell'emittente valida e prova di possesso del titolare corretta"),
      payload: r.payload as PayloadCredenziale,
      chiave,
    };
  } catch (e) {
    return { controllo: ko(spiegaErrore(e)), payload: decodificata.dati, chiave };
  }
}

async function controllaAccreditamento(payload: PayloadCredenziale | undefined, chiave: JwkPubblica | undefined, ctx: ContestoVerifica) {
  // Il DID dell'emittente nella presentazione (didEmittente nel modello) è il campo iss dell'SD-JWT.
  const did = payload?.iss;
  if (!did) return { controllo: ko("La credenziale non indica l'emittente"), emittente: null };
  let emittente: EmittenteRegistrato | null;
  try {
    emittente = await ctx.registro.leggi(did);
  } catch {
    return { controllo: ko("Registro degli emittenti non raggiungibile"), emittente: null };
  }
  if (!emittente) return { controllo: ko(`L'emittente ${did} non è presente nel registro degli emittenti fidati`), emittente };
  if (!emittente.attivo) {
    return { controllo: ko(`L'accreditamento di ${emittente.nome} è stato revocato il ${emittente.revocatoIl?.slice(0, 10)}`), emittente };
  }
  if (!chiave || impronta(chiave) !== impronta(emittente.publicKeyJwk)) {
    return { controllo: ko(`La credenziale non è firmata con la chiave registrata per ${emittente.nome}`), emittente };
  }
  return { controllo: ok(`${emittente.nome} è accreditato nel registro`), emittente };
}

async function controllaStato(payload: PayloadCredenziale | undefined, emittente: EmittenteRegistrato | null, ctx: ContestoVerifica) {
  const s = payload?.credentialStatus;
  if (!s) return ko("La credenziale non indica una lista di stato");
  if (s.type !== "BitstringStatusListEntry" || s.statusPurpose !== "revocation") return ko("Tipo di lista di stato non supportato");
  const rif = leggiUriLista(s.statusListCredential);
  if (!rif) return ko("Indirizzo della lista di stato non valido");
  if (rif.chainId !== ctx.deployment.chainId || rif.contratto !== ctx.deployment.statusListRegistry.toLowerCase()) {
    return ko("La lista di stato non è sul contratto di MINE di questa rete");
  }
  const indice = Number(s.statusListIndex);
  if (!Number.isInteger(indice) || indice < 0) return ko("Posizione nella lista di stato non valida");
  try {
    // La lista si scarica per intero e il bit si legge in locale: il nodo a cui
    // il verificatore si collega non vede quale posizione viene controllata.
    const lista = await ctx.liste.leggiLista(rif.listId);
    if (!lista) return ko("Lista di stato inesistente");
    if (!emittente || lista.proprietario.toLowerCase() !== emittente.account.toLowerCase()) {
      return ko("La lista di stato non appartiene all'emittente della credenziale");
    }
    if (indice >= lista.dimensione) return ko("Posizione fuori dalla lista di stato");
    if (lista.leggiBit(indice)) return ko("La credenziale è stata revocata dall'emittente");
    return ok("La credenziale non risulta revocata");
  } catch {
    return ko("Lista di stato non raggiungibile");
  }
}

export async function verificaPresentazione(presentazione: string, attese: Attese, ctx: ContestoVerifica): Promise<EsitoVerifica> {
  const inizio = performance.now();
  const firma = await controllaFirma(presentazione, attese);
  const accreditamento = await controllaAccreditamento(firma.payload, firma.chiave, ctx);
  const stato = await controllaStato(firma.payload, accreditamento.emittente, ctx);

  const controlli = { firma: firma.controllo, accreditamento: accreditamento.controllo, stato };
  const accettata = controlli.firma.superato && controlli.accreditamento.superato && controlli.stato.superato;
  const datiPresentati = firma.controllo.superato ? { ...(firma.payload?.credentialSubject ?? {}) } : {};
  const campiMancanti = attese.campiRichiesti.filter((c) => !(c in datiPresentati));
  const primoFallito = Object.values(controlli).find((c) => !c.superato);

  return {
    accettata,
    motivo: accettata ? undefined : primoFallito?.dettaglio,
    controlli,
    emittente: firma.payload?.iss
      ? { did: firma.payload.iss, nome: accreditamento.emittente?.nome ?? firma.payload.issuer?.name ?? firma.payload.iss }
      : undefined,
    datiPresentati,
    campiMancanti,
    rilasciataIl: firma.payload?.validFrom,
    durataMs: Math.round((performance.now() - inizio) * 10) / 10,
  };
}
