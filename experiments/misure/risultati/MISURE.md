# Riepilogo delle misure di MINE

_Misura eseguita il 16/12/2026, 22:00:57 su linux, Node v22.23.5._

| Requisito | Criterio | Risultato | Esito |
| --- | --- | --- | --- |
| RNF3 | 100% delle presentazioni di emittenti non accreditati rifiutate | 100% rifiutate; 100% rifiutate | ✔ |
| RNF7 | 95° percentile della verifica completa ≤ 3 s | 55,7 ms (solo verifica: 49,7 ms) | ✔ |
| RNF8 | Revoca con liste di stato più economica di una voce per credenziale | 1.000 revoche su una lista in uso: 5.134.540 gas contro 24.158.581 | ✔ |
| RNF9 | Verifica senza contattare l'emittente | accettata con l'emittente spento | ✔ |
| RF8 | Credenziale revocata rifiutata | rifiutata dopo la revoca | ✔ |

Dettagli: [gas-revoca.md](gas-revoca.md), [tempi-verifica.md](tempi-verifica.md), [scenari.md](scenari.md).
