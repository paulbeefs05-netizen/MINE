# RNF8 – Costo in gas della revoca

_Misura eseguita il 16/12/2026, 22:00:46 su linux, Node v22.23.5._

Confronto tra la lista di stato a bitstring di MINE (`StatusListRegistry.revokeBatch`) e un registro con una voce per credenziale (`PerCredentialRevocation.revokeBatch`, come in Cerberus). Le posizioni sono casuali; i lotti oltre 200 revoche sono divisi in più transazioni.

- **Lista nuova:** la lista non contiene revoche, quindi quasi ogni revoca scrive una parola da 256 bit ancora vuota.
- **Lista in uso:** la lista contiene già 2000 revoche: è la situazione normale di un emittente attivo.

| Revoche | Transazioni | Lista nuova (gas) | Lista in uso (gas) | Una voce per credenziale (gas) | Gas per revoca: lista in uso / voce | Risparmio (lista in uso) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 50.925 | 33.825 | 45.860 | 33.825 / 45.860 | 26,2% |
| 10 | 1 | 257.028 | 103.128 | 262.307 | 10.313 / 26.231 | 60,7% |
| 100 | 1 | 2.116.272 | 623.278 | 2.426.705 | 6233 / 24.267 | 74,3% |
| 1000 | 5 | 12.440.364 | 5.134.540 | 24.158.581 | 5135 / 24.159 | 78,7% |

**Esito RNF8:** soddisfatto per una lista in uso. Con una lista appena creata il vantaggio si riduce, perché le prime revoche scrivono parole vuote e costano quanto una voce nuova.
