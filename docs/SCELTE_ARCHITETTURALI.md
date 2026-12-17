# Scelte architetturali (attività 2.1)

Le scelte sono state prese durante lo stato dell'arte (settimane S3–S4) e
rispondono alle lacune individuate nelle soluzioni esistenti. Ogni scelta indica
i requisiti che la motivano.

## 1. Rete: blockchain permissioned con lettura pubblica

- Scrivono sulla catena solo soggetti identificati: gli enti di accreditamento
  (registro) e gli emittenti (liste di stato). Chiunque può leggere, così un
  verificatore controlla una credenziale senza registrarsi.
- Nessun costo in criptovaluta reale (RNF12).
- Nel prototipo usiamo un nodo **Hardhat** locale compatibile con Ethereum: gli
  stessi contratti girano su una rete permissioned EVM (per esempio Hyperledger
  Besu con permessi sui nodi e sugli account). La portabilità su due reti (RNF10)
  resta uno sviluppo futuro.

## 2. Dati sulla catena: solo emittenti e liste di stato

Sulla catena scriviamo solo (RNF13):

- identificativo (DID), nome, chiave pubblica e account degli **emittenti**, che
  sono organizzazioni;
- gli **accreditamenti** concessi e revocati dagli enti;
- le **liste di stato**: bit anonimi, uno per credenziale.

Le credenziali e i dati dei titolari **non vanno mai sulla catena**, nemmeno come
impronta: un'impronta di dati personali resta un dato personale e non si può
cancellare da una blockchain (linee guida EDPB). Le credenziali viaggiano solo
tra emittente, wallet e verificatore.

## 3. Registro degli emittenti fidati

- Uno smart contract (`IssuerRegistry`) contiene gli emittenti accreditati, come
  la lista degli enti fidati di ERC-3643 e la trusted issuer list di EBSI.
- Solo gli enti di accreditamento possono registrare emittenti (RF1, RNF1) e solo
  l'ente che ha concesso un accreditamento può revocarlo (RF2).
- Il verificatore confronta la chiave che ha firmato la credenziale con quella
  registrata per il DID dell'emittente: un emittente che imita il profilo di uno
  reale viene rifiutato (RNF3, attacco descritto da Baldi et al.).
- Nel prototipo gli enti sono fissati alla creazione del contratto; l'ammissione
  di nuovi enti con voto (RF3) è uno sviluppo futuro.

## 4. Revoca con liste di stato a bitstring

- Ogni emittente crea le proprie liste (`StatusListRegistry`) secondo il modello
  della W3C Bitstring Status List: almeno 2^17 = 131.072 posizioni (RNF6), un bit
  per credenziale, posizione scelta a caso al rilascio.
- Solo chi ha creato una lista può modificarla (RNF2); la revoca è definitiva (RF8).
- Una revoca cambia una parola da 256 bit invece di aggiungere una voce per
  credenziale: il costo in gas cresce meno che in un registro con una voce per
  credenziale come Cerberus (RNF8, seconda domanda di ricerca).
- Il verificatore scarica dalla catena l'intera lista e controlla il bit in
  locale: non contatta mai l'emittente (RNF9), e il nodo a cui si collega non
  vede quale posizione gli interessa. Per questo il contratto non offre la
  lettura di una sola posizione, e la dimensione minima (RNF6) rende la lista un
  insieme abbastanza grande da nascondere la singola credenziale.

## 5. Formato della credenziale: SD-JWT, con BBS in un esperimento separato

- Le credenziali seguono il W3C VC Data Model 2.0 in formato **SD-JWT** (RNF15):
  ogni campo è divulgabile da solo (RF10) e il Key Binding JWT lega la
  presentazione alla chiave del titolare.
- **BBS** permette presentazioni non collegabili, ma le librerie sono meno mature
  e la standardizzazione non è conclusa; inoltre la posizione nella lista di
  stato renderebbe di nuovo collegabili le presentazioni. Per questo BBS è
  confrontato con SD-JWT in un esperimento separato (attività 4.3, RF5).
