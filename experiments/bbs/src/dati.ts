/** Credenziale di prova usata in tutto l'esperimento (attività 4.3). */
import type { DatiMicroCredenziale } from "@mine/common/tipi";
import type { IntestazioneBbs } from "./bbs.ts";

export const DATI: DatiMicroCredenziale = {
  givenName: "Maria",
  familyName: "Rossi",
  birthDate: "2002-05-14",
  title: "Fondamenti di blockchain e credenziali verificabili",
  learningOutcomes: [
    "Descrivere il funzionamento di una blockchain permissioned",
    "Emettere e verificare credenziali W3C con divulgazione selettiva",
  ],
  workload: 3,
  eqfLevel: 6,
  assessment: "Esame scritto con progetto finale",
  participation: "mista",
  qualityAssurance: "Valutazione interna del corso di laurea",
  grade: "28/30",
};

export const INTESTAZIONE: IntestazioneBbs = {
  issuer: { id: "did:web:universita-demo.example", name: "Università degli Studi Demo", country: "IT" },
  validFrom: "2026-12-01T10:00:00.000Z",
  type: ["VerifiableCredential", "MicroCredential"],
  credentialStatus: {
    statusListCredential: "eip155:31337:0x5fbdb2315678afecb367f032d93f642f64180aa3/status-lists/1",
    statusListIndex: "71318",
  },
};

/** I campi mostrati nel confronto: quelli che chiede il verificatore della demo. */
export const CAMPI_MOSTRATI = ["title", "workload", "grade"];
