# Confronto tra SD-JWT e BBS

_Misura eseguita il 31/12/2026, 18:35:27 su win32, Node v26.15.1; 30 ripetizioni, valori mediani._

Stessa credenziale (11 campi), stessi campi mostrati: title, workload, grade. SD-JWT con ES256 e Key Binding JWT; BBS con la ciphersuite BLS12-381-SHA-256 (draft IRTF CFRG).

## Tempi (ms)

| Operazione | SD-JWT | BBS |
| --- | --- | --- |
| Firma dell'emittente | 0,52 | 77,14 |
| Presentazione del titolare | 0,51 | 122,24 |
| Verifica | 0,53 | 118,77 |

## Dimensioni (byte)

| Oggetto | SD-JWT | BBS |
| --- | --- | --- |
| Credenziale nel wallet | 3097 | 836 |
| Presentazione inviata al verificatore | 2607 | 1233 (prova: 528) |

Tutte le verifiche hanno dato l'esito atteso: **sì**.

Note:
- la presentazione SD-JWT include il Key Binding JWT, che lega la presentazione alla chiave del titolare; la prova BBS di base non ha un legame con il titolare, che richiederebbe estensioni (per esempio le firme cieche o gli pseudonimi del draft CFRG);
- i tempi sono quelli delle librerie JavaScript usate (`@sd-jwt/core` con le primitive di Node e `@digitalbazaar/bbs-signatures` con `@noble/curves`), non di implementazioni ottimizzate.
