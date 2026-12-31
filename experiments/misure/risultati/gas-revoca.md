# RNF8 – Costo in gas della revoca

_Misura eseguita il 31/12/2026, 18:34:48 su win32, Node v26.15.1._

Confronto tra la lista di stato a bitstring di MINE (`StatusListRegistry.revokeBatch`) e un registro con una voce per credenziale (`PerCredentialRevocation.revokeBatch`, come in Cerberus). Le posizioni sono casuali; i lotti oltre 200 revoche sono divisi in più transazioni.

- **Lista nuova:** la lista non contiene revoche, quindi quasi ogni revoca scrive una parola da 256 bit ancora vuota.
- **Lista in uso:** la lista contiene già 2000 revoche: è la situazione normale di un emittente attivo.

| Revoche | Transazioni | Lista nuova (gas) | Lista in uso (gas) | Una voce per credenziale (gas) | Gas per revoca: lista in uso / voce | Risparmio (lista in uso) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 50.925 | 33.825 | 45.848 | 33.825 / 45.848 | 26,2% |
| 10 | 1 | 257.052 | 86.028 | 262.283 | 8603 / 26.228 | 67,2% |
| 100 | 1 | 2.071.376 | 594.336 | 2.426.693 | 5943 / 24.267 | 75,5% |
| 1000 | 5 | 12.358.266 | 5.155.788 | 24.158.557 | 5156 / 24.159 | 78,7% |

**Esito RNF8:** soddisfatto per una lista in uso. Con una lista appena creata il vantaggio si riduce, perché le prime revoche scrivono parole vuote e costano quanto una voce nuova.
