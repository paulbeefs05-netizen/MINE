# Riepilogo delle misure di MINE

_Misura eseguita il 31/12/2026, 18:35:02 su win32, Node v26.15.1._

| Requisito | Criterio | Risultato | Esito |
| --- | --- | --- | --- |
| RNF3 | 100% delle presentazioni di emittenti non accreditati rifiutate | 100% rifiutate; 100% rifiutate | ✔ |
| RNF7 | 95° percentile della verifica completa ≤ 3 s | 76,2 ms (solo verifica: 69,4 ms) | ✔ |
| RNF8 | Revoca con liste di stato più economica di una voce per credenziale | 1.000 revoche su una lista in uso: 5.155.788 gas contro 24.158.557 | ✔ |
| RNF9 | Verifica senza contattare l'emittente | accettata con l'emittente spento | ✔ |
| RF8 | Credenziale revocata rifiutata | rifiutata dopo la revoca | ✔ |

Dettagli: [gas-revoca.md](gas-revoca.md), [tempi-verifica.md](tempi-verifica.md), [scenari.md](scenari.md).
