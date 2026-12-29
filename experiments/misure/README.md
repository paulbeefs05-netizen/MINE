# Scenari dimostrativi e misure (attività 4.2)

| Script | Requisito | Cosa misura |
| --- | --- | --- |
| `src/gas-revoca.ts` | RNF8 | gas di lotti da 1, 10, 100 e 1.000 revoche: lista di stato (nuova e in uso) contro un registro con una voce per credenziale |
| `src/tempi-verifica.ts` | RNF7 | 100 verifiche consecutive: tempo dei tre controlli e del ciclo completo, mediana e 95° percentile |
| `src/scenari.ts` | RNF3, RF8, RNF9 | emittente non accreditato che imita uno reale (20 tentativi per due varianti), credenziale revocata, verifica con l'emittente spento |
| `src/tutte.ts` | — | esegue tutto e scrive il riepilogo `risultati/MISURE.md` |

```bash
npm run misure              # tutto
npm run gas -w experiments/misure
npm run tempi -w experiments/misure
npm run scenari -w experiments/misure
```

Ogni script avvia da solo una rete di prova su una porta dedicata (8621–8623).
I risultati in Markdown sono in `risultati/`; i dati grezzi in JSON non vanno nel
repository.
