# Architettura e interfacce (attività 2.2)

## Componenti

```
                 ┌────────────────────── Rete di prova (EVM) ──────────────────────┐
                 │   IssuerRegistry                    StatusListRegistry          │
                 │   (emittenti accreditati)           (liste di stato a bitstring)│
                 └──────▲──────────────────────▲───────────────▲──────────▲───────┘
           registra/revoca│          legge chiave │     revoca   │    legge │ bit
                          │          e stato      │              │          │
┌──────────────────┐      │   ┌──────────────────┐│   ┌──────────┴───────┐  │
│ Ente di          │──────┘   │ Verificatore     │┘   │ Emittente        │  │
│ accreditamento   │          │ :3004            │────┼──────────────────┼──┘
│ :3001            │          └──────▲───────────┘    │ :3002            │
└──────────────────┘   richiesta     │ presentazione  └────────┬─────────┘
                        (nonce)      │ SD-JWT + KB-JWT         │ credenziale SD-JWT
                              ┌──────┴───────────┐             │
                              │ Wallet del       │◄────────────┘
                              │ titolare :3003   │
                              └──────────────────┘
```

| Componente | Cartella | Firma transazioni | Dati locali |
| --- | --- | --- | --- |
| Ente di accreditamento | `apps/ente` | sì (account dell'ente) | nessuno |
| Emittente | `apps/emittente` | sì (account dell'emittente) | chiave di firma, credenziali emesse |
| Wallet del titolare | `apps/wallet` | no | chiave del titolare, credenziali |
| Verificatore | `apps/verificatore` | no (solo letture) | richieste in corso |

Ogni componente è un server Node.js con API JSON e una pagina web. Il codice
condiviso è in `packages/common`; i tipi scambiati tra i componenti sono in
`packages/common/src/tipi.ts`.

## Smart contract

### `IssuerRegistry`

| Funzione | Chi | Requisito |
| --- | --- | --- |
| `registerIssuer(did, name, publicKeyJwk, account)` | ente di accreditamento | RF1, RNF1 |
| `revokeAccreditation(did)` | ente che ha concesso l'accreditamento | RF2 |
| `isAccredited(did)`, `getIssuer(did)` | chiunque | RF13 |
| `issuerCount()`, `issuerAt(i)` | chiunque | pagina dell'ente |

### `StatusListRegistry`

| Funzione | Chi | Requisito |
| --- | --- | --- |
| `createList(size)` (size ≥ 2^17, multiplo di 256) | emittente | RNF6 |
| `revoke(listId, index)`, `revokeBatch(listId, indexes)` | proprietario della lista | RF8, RNF2 |
| `getList(listId)`, `getWords(listId, da, quante)` | chiunque | RF13: la lista si legge per intero; non c'è una lettura di una sola posizione |

## Formato della credenziale

SD-JWT con intestazione `typ: "vc+sd-jwt"`, `alg: "ES256"`, `jwk` (chiave
dell'emittente) e payload secondo il W3C VC Data Model 2.0:

```json
{
  "@context": ["https://www.w3.org/ns/credentials/v2", "https://mine.example/contexts/microcredential/v1"],
  "type": ["VerifiableCredential", "MicroCredential"],
  "issuer": { "id": "did:web:universita-demo.example", "name": "Università degli Studi Demo", "country": "IT" },
  "validFrom": "2026-12-01T10:00:00Z",
  "credentialSubject": { "_sd": ["…un'impronta per ogni campo…"] },
  "credentialStatus": {
    "id": "eip155:31337:0x…/status-lists/1#71318",
    "type": "BitstringStatusListEntry",
    "statusPurpose": "revocation",
    "statusListIndex": "71318",
    "statusListCredential": "eip155:31337:0x…/status-lists/1"
  },
  "iss": "did:web:universita-demo.example",
  "iat": 1796124816,
  "cnf": { "jwk": { "kty": "EC", "crv": "P-256", "x": "…", "y": "…" } }
}
```

I campi del soggetto (`givenName`, `familyName`, `birthDate`, `title`,
`learningOutcomes`, `workload`, `eqfLevel`, `assessment`, `participation`,
`qualityAssurance`, `grade`) corrispondono agli elementi obbligatori
dell'Allegato I più il voto e sono tutti divulgabili in modo selettivo.

## API dei componenti

### Ente di accreditamento (`:3001`)

| Metodo e percorso | Descrizione |
| --- | --- |
| `GET /api/info` | indirizzo dell'ente e del registro |
| `GET /api/emittenti` | emittenti nel registro |
| `POST /api/emittenti` | RF1: `{ did, nome, account, publicKeyJwk }` |
| `POST /api/emittenti/revoca` | RF2: `{ did }` |
| `GET /api/importa?url=` | legge i dati per l'accreditamento dal servizio dell'emittente |

### Emittente (`:3002`)

| Metodo e percorso | Descrizione |
| --- | --- |
| `GET /api/info` | DID, nome, account, chiave pubblica, lista di stato, accreditamento |
| `GET /api/credenziali` | credenziali emesse |
| `POST /api/credenziali` | RF4: `{ dati, wallet }`; chiede la chiave al wallet e gli invia la credenziale |
| `POST /api/credenziali/:id/revoca` | RF8 |

### Wallet (`:3003`)

| Metodo e percorso | Descrizione |
| --- | --- |
| `GET /api/titolare/chiave` | chiave pubblica del titolare (per il legame `cnf`) |
| `POST /api/offerte` | l'emittente consegna `{ credenziale, emittente }` |
| `GET /api/offerte`, `POST /api/offerte/:id/accetta`, `POST /api/offerte/:id/rifiuta` | RF9 |
| `GET /api/credenziali`, `DELETE /api/credenziali/:id` | credenziali salvate |
| `GET /api/richiesta?uri=` | legge una richiesta di presentazione |
| `POST /api/presentazioni` | RF10: `{ credenziale, richiesta, campi }` |

### Verificatore (`:3004`)

| Metodo e percorso | Descrizione |
| --- | --- |
| `POST /api/richieste` | RF12: `{ campi, scopo }` → richiesta con nonce, `request_uri`, link per il wallet |
| `GET /api/richieste/:id` | la richiesta, letta dal wallet |
| `POST /api/richieste/:id/risposta` | il wallet invia `{ presentazione }`; la richiesta viene prenotata subito, prima dei controlli, e una seconda presentazione riceve 409; risposta: esito (RF13–RF15) |
| `GET /api/richieste/:id/esito` | esito, per la pagina del verificatore |

## Flussi

**Accreditamento.** L'ente legge i dati dell'emittente (DID, nome, account,
chiave pubblica) e chiama `registerIssuer`.

**Rilascio.** L'emittente chiede al wallet la chiave pubblica del titolare,
sceglie a caso una posizione libera nella propria lista di stato, firma la
credenziale e la invia al wallet come offerta. Il titolare la accetta.

**Presentazione e verifica.** Il verificatore crea una richiesta con i campi
richiesti e un nonce. Il wallet mostra la richiesta, il titolare sceglie i campi
e il wallet invia l'SD-JWT con le sole divulgazioni scelte e un Key Binding JWT
(audience = verificatore, nonce della richiesta). Il verificatore esegue i tre
controlli:

1. **firma**: firma dell'emittente, integrità delle divulgazioni, Key Binding JWT;
2. **accreditamento**: il DID è attivo nel registro e la chiave che ha firmato è
   quella registrata;
3. **stato**: la lista è sul contratto di MINE e appartiene all'emittente; il
   verificatore la scarica per intero e controlla in locale che il bit della
   credenziale sia 0, così il nodo a cui si collega non vede quale posizione
   viene controllata.

Prima dei controlli il verificatore prenota la richiesta, cioè la segna come
usata: di due presentazioni arrivate insieme viene verificata solo la prima.

La presentazione è accettata solo se supera tutti e tre i controlli; l'esito
riporta ciascun controllo e il motivo del rifiuto (RF14).
