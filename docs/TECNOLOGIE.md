# Linguaggi, librerie e rete di prova (attività 2.3)

| Ambito | Scelta | Motivo |
| --- | --- | --- |
| Smart contract | Solidity 0.8.28 | linguaggio di riferimento per le reti EVM, comprese quelle permissioned (Besu) |
| Sviluppo e test dei contratti | Hardhat 2 con ethers v6 e chai | nodo locale, compilazione e test in TypeScript nello stesso strumento |
| Rete di prova | nodo Hardhat locale, chainId 31337 | gratuito e senza criptovaluta reale (RNF12); stessi contratti di una rete EVM permissioned |
| Componenti | TypeScript su Node.js 20+, eseguito con `tsx` | un solo linguaggio per tutti i componenti e per i test |
| Server web | Express 5 | API JSON e pagine statiche con poche righe |
| Pagine | HTML, CSS e JavaScript senza framework | quattro pagine semplici, nessun passaggio di compilazione |
| Accesso alla catena | ethers v6 | client Ethereum maturo, ABI leggibili |
| SD-JWT | `@sd-jwt/core` (OpenWallet Foundation) | implementazione di riferimento della RFC SD-JWT, con Key Binding JWT |
| Firme ES256 | modulo `crypto` di Node.js | P-256 è la curva richiesta dagli ecosistemi europei (EUDI) |
| BBS (esperimento) | `@digitalbazaar/bbs-signatures` | implementa il draft IRTF CFRG su BLS12-381 |
| Test dei componenti | `node:test` | integrato in Node.js, nessuna dipendenza in più |

## Account della rete di prova

Il nodo Hardhat crea 20 account dalla frase pubblica
`test test test test test test test test test test test junk`. Il prototipo usa:

| Indice | Ruolo |
| --- | --- |
| 0 | installazione dei contratti |
| 1 | ente di accreditamento |
| 2 | emittente della demo (Università degli Studi Demo) |
| 3, 4 | emittenti falsi negli scenari RNF3 |

Le chiavi sono pubbliche e servono solo in locale: non vanno mai usate su una
rete reale. Ogni valore si può cambiare con le variabili d'ambiente elencate in
`packages/common/src/config.ts` (per esempio `MINE_RPC_URL`, `MINE_CHIAVE_ENTE`).

## Porte

| Componente | Porta |
| --- | --- |
| Nodo Hardhat | 8545 |
| Ente di accreditamento | 3001 |
| Emittente | 3002 |
| Wallet | 3003 |
| Verificatore | 3004 |
