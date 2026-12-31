# Scenari dimostrativi

_Misura eseguita il 31/12/2026, 18:35:02 su win32, Node v26.15.1._

| Scenario | Tentativi | Atteso | Ottenuto | Motivo dell'ultimo esito | Esito |
| --- | --- | --- | --- | --- | --- |
| RNF3 – profilo imitato, DID diverso | 20 | 100% rifiutate | 100% rifiutate | L'emittente did:web:universita-demo.example.it non è presente nel registro degli emittenti fidati | ✔ |
| RNF3 – DID dell'università, chiave diversa | 20 | 100% rifiutate | 100% rifiutate | La credenziale non è firmata con la chiave registrata per Università degli Studi Demo | ✔ |
| Credenziale revocata | 1 | accettata prima, rifiutata dopo la revoca | accettata prima, rifiutata dopo | La credenziale è stata revocata dall'emittente | ✔ |
| RNF9 – servizio dell'emittente spento | 1 | accettata | accettata | verifica eseguita solo con la catena | ✔ |
