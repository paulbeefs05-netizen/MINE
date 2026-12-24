# Collegabilità delle presentazioni

_Analisi eseguita il 16/12/2026, 22:01:11; 10 presentazioni della stessa credenziale a 10 verificatori diversi, con gli stessi campi mostrati (title, workload, grade)._

Per ogni formato sono elencati i valori, diversi dai dati mostrati, che risultano identici in tutte le presentazioni: verificatori che si scambiano le presentazioni possono usarli per collegarle.

| Formato | Valori osservati dal verificatore | Valori identici in tutte le presentazioni | Collegabili |
| --- | --- | --- | --- |
| SD-JWT | firma dell'emittente; impronte delle divulgazioni (_sd); sali delle divulgazioni; chiave del titolare (cnf); posizione nella lista di stato | firma dell'emittente; impronte delle divulgazioni (_sd); sali delle divulgazioni; chiave del titolare (cnf); posizione nella lista di stato | sì |
| BBS con lista di stato | prova BBS; posizione nella lista di stato | posizione nella lista di stato | sì |
| BBS senza lista di stato | prova BBS | nessuno | no |

Lettura dei risultati:
- in SD-JWT la firma dell'emittente, le impronte e i sali sono gli stessi a ogni presentazione: le presentazioni sono sempre collegabili, a meno di rilasciare al titolare più copie della credenziale da usare una volta sola;
- BBS genera una prova diversa a ogni presentazione, quindi senza altri riferimenti le presentazioni non sono collegabili;
- se però il verificatore deve controllare la revoca con la lista di stato, la posizione della credenziale nella lista è la stessa a ogni presentazione e rende di nuovo collegabili presentazioni diverse. Per questo nel prototipo BBS resta un esperimento separato e non entra nel flusso con la lista di stato.
