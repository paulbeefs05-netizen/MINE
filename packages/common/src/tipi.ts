/**
 * Interfacce tra i componenti di MINE (attività 2.2).
 *
 * Questo file descrive i dati che si scambiano emittente, wallet e verificatore
 * e il modello della micro-credenziale. Le API HTTP di ogni componente sono
 * descritte in docs/ARCHITETTURA.md.
 */

/** Chiave pubblica in formato JWK (curva P-256, algoritmo ES256). */
export interface JwkPubblica {
  kty: "EC";
  crv: "P-256";
  x: string;
  y: string;
  [k: string]: unknown;
}

/** Chiave privata in formato JWK: non deve mai lasciare il componente che la possiede. */
export interface JwkPrivata extends JwkPubblica {
  d: string;
}

// ------------------------------------------------------------------ credenziale

/**
 * Elementi della micro-credenziale: corrispondono agli elementi obbligatori
 * dell'Allegato I della Raccomandazione del Consiglio del 16 giugno 2022, più il
 * voto. Ognuno è divulgabile in modo selettivo (RF10).
 */
export interface DatiMicroCredenziale {
  /** Identificazione del discente */
  givenName: string;
  familyName: string;
  birthDate: string; // AAAA-MM-GG
  /** Titolo della micro-credenziale */
  title: string;
  /** Risultati dell'apprendimento */
  learningOutcomes: string[];
  /** Carico di lavoro in crediti ECTS */
  workload: number;
  /** Livello del Quadro europeo delle qualifiche (EQF), se previsto */
  eqfLevel?: number;
  /** Tipo di valutazione */
  assessment: string;
  /** Forma di partecipazione: in presenza, online o mista */
  participation: "in presenza" | "online" | "mista";
  /** Tipo di garanzia della qualità usata per definire la micro-credenziale */
  qualityAssurance: string;
  /** Voto, se previsto (es. "28/30") */
  grade?: string;
}

export type CampoCredenziale = keyof DatiMicroCredenziale;

export interface DescrizioneCampo {
  chiave: CampoCredenziale;
  etichetta: string;
  /** true se il campo è un dato personale del titolare */
  personale: boolean;
  obbligatorio: boolean;
}

/** Elenco dei campi nell'ordine in cui le interfacce li mostrano. */
export const CAMPI: DescrizioneCampo[] = [
  { chiave: "givenName", etichetta: "Nome", personale: true, obbligatorio: true },
  { chiave: "familyName", etichetta: "Cognome", personale: true, obbligatorio: true },
  { chiave: "birthDate", etichetta: "Data di nascita", personale: true, obbligatorio: true },
  { chiave: "title", etichetta: "Titolo", personale: false, obbligatorio: true },
  { chiave: "learningOutcomes", etichetta: "Risultati dell'apprendimento", personale: false, obbligatorio: true },
  { chiave: "workload", etichetta: "Carico di lavoro (ECTS)", personale: false, obbligatorio: true },
  { chiave: "eqfLevel", etichetta: "Livello EQF", personale: false, obbligatorio: false },
  { chiave: "assessment", etichetta: "Tipo di valutazione", personale: false, obbligatorio: true },
  { chiave: "participation", etichetta: "Forma di partecipazione", personale: false, obbligatorio: true },
  { chiave: "qualityAssurance", etichetta: "Garanzia della qualità", personale: false, obbligatorio: true },
  { chiave: "grade", etichetta: "Voto", personale: true, obbligatorio: false },
];

export const ETICHETTE: Record<string, string> = Object.fromEntries(CAMPI.map((c) => [c.chiave, c.etichetta]));

/** Riferimento alla lista di stato nella credenziale (W3C Bitstring Status List). */
export interface VoceStato {
  id: string;
  type: "BitstringStatusListEntry";
  statusPurpose: "revocation";
  statusListIndex: string;
  /** URI della lista sulla catena: eip155:<chainId>:<contratto>/status-lists/<id> */
  statusListCredential: string;
}

/** Payload della credenziale firmata (W3C VC Data Model 2.0 in SD-JWT). */
export interface PayloadCredenziale {
  "@context": string[];
  type: string[];
  issuer: { id: string; name: string; country: string };
  validFrom: string;
  credentialSubject: Partial<DatiMicroCredenziale>;
  credentialStatus: VoceStato;
  iss: string;
  iat: number;
  cnf: { jwk: JwkPubblica };
  [k: string]: unknown;
}

// ------------------------------------------------------------------ presentazione

/** Richiesta di presentazione creata dal verificatore (RF12). */
export interface RichiestaPresentazione {
  id: string;
  /** Identificativo del verificatore: diventa l'audience del Key Binding JWT */
  client_id: string;
  nome_verificatore: string;
  nonce: string;
  campi: CampoCredenziale[];
  scopo: string;
  /** Indirizzo a cui il wallet invia la presentazione */
  response_uri: string;
  creata_il: string;
}

/** Messaggio che il wallet invia al verificatore: contiene solo la presentazione. */
export interface RispostaPresentazione {
  presentazione: string; // SD-JWT con le divulgazioni scelte e il Key Binding JWT
}

/** Esito di uno dei tre controlli (RF13, RF14). */
export interface Controllo {
  superato: boolean;
  dettaglio: string;
}

/** Esito della verifica di una presentazione. */
export interface EsitoVerifica {
  accettata: boolean;
  motivo?: string;
  controlli: {
    firma: Controllo;
    accreditamento: Controllo;
    stato: Controllo;
  };
  emittente?: { did: string; nome: string };
  /** Dati che il titolare ha scelto di mostrare (RF15) */
  datiPresentati: Partial<DatiMicroCredenziale>;
  campiMancanti: CampoCredenziale[];
  rilasciataIl?: string;
  durataMs: number;
}

// ------------------------------------------------------------------ emittente e wallet

/** Credenziale emessa, come la vede l'emittente nel proprio archivio. */
export interface CredenzialeEmessa {
  id: string;
  titolare: string;
  titolo: string;
  emessaIl: string;
  listId: number;
  indice: number;
  revocata: boolean;
  revocataIl?: string;
}

/** Offerta di una credenziale che l'emittente invia al wallet (RF9). */
export interface OffertaCredenziale {
  credenziale: string; // SD-JWT con tutte le divulgazioni
  emittente: string;   // nome dell'emittente, per mostrarlo al titolare
}

/** Dati che l'emittente comunica all'ente per farsi accreditare. */
export interface DatiAccreditamento {
  did: string;
  nome: string;
  account: string;
  publicKeyJwk: JwkPubblica;
}
