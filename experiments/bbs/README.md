# Esperimento: SD-JWT e BBS a confronto (attività 4.3)

L'esperimento risponde alla terza domanda di ricerca: quanto costa, in tempi e
dimensioni, passare da SD-JWT a BBS, e quanto si guadagna in non collegabilità
delle presentazioni. Copre in parte RF5 (scelta del formato), che nel prototipo
non entra nel flusso principale.

## Metodo

- La stessa micro-credenziale (`src/dati.ts`) è firmata con SD-JWT (ES256) e con
  BBS (BLS12-381-SHA-256, draft IRTF CFRG).
- In entrambi i casi il titolare mostra gli stessi campi: titolo, ECTS e voto.
- `src/confronto.ts` misura firma, presentazione e verifica per N ripetizioni
  (variabile `RIPETIZIONI`, predefinito 30) e le dimensioni di credenziale e
  presentazione.
- `src/collegabilita.ts` presenta la stessa credenziale a K verificatori
  (variabile `VERIFICATORI`, predefinito 10) e cerca i valori che si ripetono
  identici in tutte le presentazioni, oltre ai dati mostrati. Il caso BBS è
  ripetuto con e senza il riferimento alla lista di stato.

## Esecuzione

```bash
npm run confronto-bbs
```

I risultati sono in `risultati/confronto-bbs.md` e `risultati/collegabilita.md`.

## Limiti

- La prova BBS di base non è legata alla chiave del titolare: chi copia la
  credenziale può presentarla. SD-JWT usa invece il Key Binding JWT.
- I tempi dipendono dalle librerie JavaScript usate e dalla macchina: servono per
  confrontare i due formati tra loro, non come valori assoluti.
- La prova di predicato sul voto (RF11) richiederebbe prove a conoscenza zero
  aggiuntive ed è uno sviluppo futuro.
