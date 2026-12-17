# MINE – Micro-credenziali verificabili su blockchain

Prototipo del progetto MINE (Gruppo 41): un sistema per rilasciare, conservare e
verificare micro-credenziali secondo la Raccomandazione del Consiglio del 16
giugno 2022, con un **registro degli emittenti fidati** e **liste di stato a
bitstring** su una rete blockchain di prova.

Il prototipo copre il flusso di base:

1. un **ente di accreditamento** registra un emittente nel registro sulla catena;
2. l'**emittente** rilascia una micro-credenziale firmata in formato SD-JWT;
3. il **titolare** la conserva nel proprio **wallet** e, a ogni presentazione, sceglie quali dati mostrare;
4. il **verificatore** controlla in un solo passaggio la firma, l'accreditamento dell'emittente e lo stato della credenziale;
5. se l'emittente revoca la credenziale, la verifica successiva fallisce.

La firma BBS è confrontata con SD-JWT in un esperimento separato (`experiments/bbs`).

## Struttura del repository

| Cartella | Contenuto | Attività |
| --- | --- | --- |
| `docs/` | Scelte architetturali, architettura e interfacce, tecnologie, guida | 2.1–2.3, 3.6 |
| `contracts/` | Smart contract Solidity: registro degli emittenti e liste di stato; test | 3.1, 3.2, 4.1 |
| `packages/common/` | Codice condiviso: modello della credenziale, accesso alla catena, chiavi, SD-JWT | 2.2, 3.1–3.3, 3.6 |
| `apps/ente/` | Applicazione dell'ente di accreditamento | 3.1 |
| `apps/emittente/` | Servizio dell'emittente | 3.3 |
| `apps/wallet/` | Wallet del titolare | 3.4 |
| `apps/verificatore/` | Applicazione del verificatore | 3.5 |
| `scripts/` | Deploy, avvio di tutto il sistema, scenario dimostrativo | 3.1, 3.6 |
| `tests/integrazione/` | Test automatici dei componenti | 4.1 |
| `experiments/misure/` | Scenari dimostrativi e misure (gas, tempi) | 4.2 |
| `experiments/bbs/` | Confronto tra SD-JWT e BBS | 4.3 |

## Comandi principali

Servono Node.js 20 o successivo e npm.

```bash
npm install          # installa le dipendenze di tutti i componenti
npm run avvia        # rete di prova, contratti e i quattro componenti
npm run scenario     # scenario dimostrativo completo da riga di comando
npm test             # test dei contratti e test di integrazione
npm run misure       # misure di gas e tempi, scenari RNF3 e RNF9
npm run confronto-bbs  # esperimento SD-JWT / BBS
```

La guida completa all'installazione e alla demo è in [`docs/GUIDA.md`](docs/GUIDA.md).
