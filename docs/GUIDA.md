# Guida all'installazione e alla demo (attività 3.6)

## Requisiti

- Node.js 20 o successivo (consigliato 22) e npm;
- un browser recente;
- connessione a internet solo per il primo `npm install` e per la prima
  compilazione, che scarica il compilatore Solidity.

## Installazione

```bash
git clone <indirizzo del repository> mine
cd mine
npm install
npm run compila      # compila gli smart contract
```

## Avvio rapido

```bash
npm run avvia
```

Il comando avvia il nodo Hardhat sulla porta 8545, installa i contratti,
accredita l'emittente della demo e avvia i quattro componenti:

| Ruolo | Indirizzo |
| --- | --- |
| Ente di accreditamento | http://localhost:3001 |
| Emittente (Università degli Studi Demo) | http://localhost:3002 |
| Wallet del titolare | http://localhost:3003 |
| Verificatore (Azienda Demo) | http://localhost:3004 |

La rete di prova riparte vuota a ogni avvio, quindi anche i dati della demo
precedente vengono cancellati. Opzioni:

- `npm run avvia -- --senza-accreditamento`: l'emittente va accreditato a mano
  dalla pagina dell'ente (utile per mostrare RF1);
- `npm run avvia -- --senza-compilazione`: salta la compilazione dei contratti.

### Avvio dei componenti uno per uno

```bash
npm run nodo           # terminale 1: nodo Hardhat
npm run deploy         # installa i contratti e scrive contracts/deployments/localhost.json
npm run ente           # terminale 2
npm run emittente      # terminale 3
npm run wallet         # terminale 4
npm run verificatore   # terminale 5
```

## Demo passo per passo

1. **Accreditamento (RF1).** Se hai usato `--senza-accreditamento`, apri la pagina
   dell'ente, scheda *Registra un emittente*, premi *Importa i dati
   dall'emittente* e poi *Registra nel registro*. L'università compare tra gli
   emittenti accreditati.
2. **Rilascio (RF4).** Nella pagina dell'emittente premi *Compila con dati di
   esempio* e poi *Firma e invia al wallet*.
3. **Ricezione (RF9).** Nel wallet apri *Da accettare*, controlla i dati e premi
   *Salva nel wallet*.
4. **Richiesta (RF12).** Nella pagina del verificatore scegli i dati richiesti
   (per esempio titolo, ECTS e voto) e premi *Crea la richiesta*, poi *Apri nel
   wallet della demo*.
5. **Presentazione (RF10).** Nel wallet sono già selezionati i dati richiesti:
   puoi toglierne o aggiungerne altri. Premi *Invia la presentazione*.
6. **Esito (RF13–RF15).** La pagina del verificatore mostra i tre controlli e i
   soli dati mostrati dal titolare.
7. **Revoca (RF8).** Nella pagina dell'emittente, scheda *Credenziali emesse*,
   revoca la credenziale e ripeti i passi 4–6: il controllo sullo stato fallisce.
8. **Revoca dell'accreditamento (RF2).** Nella pagina dell'ente revoca
   l'università: tutte le sue credenziali vengono rifiutate.

Lo stesso percorso si può eseguire da riga di comando con `npm run scenario`
(se il sistema non è avviato, lo scenario ne avvia uno temporaneo).

## Test

```bash
npm test                    # tutti i test
npm run test:contratti      # test degli smart contract (Hardhat)
npm run test:integrazione   # test dei componenti con una rete di prova dedicata
```

I test di integrazione avviano da soli un nodo Hardhat sulle porte 8611 e 8612.

## Misure ed esperimento BBS

```bash
npm run misure          # RNF3, RNF7, RNF8, RNF9 → experiments/misure/risultati/MISURE.md
npm run confronto-bbs   # SD-JWT contro BBS → experiments/bbs/risultati/
```

## Problemi frequenti

| Problema | Soluzione |
| --- | --- |
| `File di deploy non trovato` | avvia il nodo (`npm run nodo`) ed esegui `npm run deploy`, oppure usa `npm run avvia` |
| `Sulla porta 8545 c'è già un nodo attivo` | chiudi l'altro nodo o usa il nodo già avviato |
| `EADDRINUSE` su una porta 300x | un componente è già in esecuzione: chiudilo o cambia porta con `MINE_PORTA_EMITTENTE` ecc. |
| Il wallet non riceve la credenziale | controlla che l'indirizzo del wallet nel modulo dell'emittente sia giusto |
| Errori di nonce dopo aver riavviato il nodo | riavvia anche i componenti: il nodo riparte da zero |
