/** Funzioni comuni alle misure: statistiche e salvataggio dei risultati. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CARTELLA_RISULTATI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "risultati");

export function percentile(valori: number[], p: number): number {
  const ordinati = [...valori].sort((a, b) => a - b);
  const i = Math.min(ordinati.length - 1, Math.ceil((p / 100) * ordinati.length) - 1);
  return ordinati[Math.max(0, i)];
}

export function media(valori: number[]): number {
  return valori.reduce((a, b) => a + b, 0) / valori.length;
}

export const fmt = (n: number, cifre = 1) => n.toLocaleString("it-IT", { maximumFractionDigits: cifre, minimumFractionDigits: 0 });

/** Tabella Markdown da intestazioni e righe. */
export function tabella(intestazioni: string[], righe: (string | number)[][]): string {
  return [
    `| ${intestazioni.join(" | ")} |`,
    `| ${intestazioni.map(() => "---").join(" | ")} |`,
    ...righe.map((r) => `| ${r.join(" | ")} |`),
  ].join("\n");
}

/** Salva il risultato in Markdown (da leggere) e in JSON (dati grezzi). */
export function salvaRisultato(nome: string, markdown: string, dati: unknown) {
  fs.mkdirSync(CARTELLA_RISULTATI, { recursive: true });
  fs.writeFileSync(path.join(CARTELLA_RISULTATI, `${nome}.md`), markdown);
  fs.writeFileSync(path.join(CARTELLA_RISULTATI, `${nome}.json`), JSON.stringify(dati, null, 2));
  console.log(`Risultati salvati in experiments/misure/risultati/${nome}.md`);
}

/** true se il file è stato lanciato direttamente da riga di comando. */
export function eseguitoDirettamente(url: string): boolean {
  return !!process.argv[1] && fileURLToPath(url) === path.resolve(process.argv[1]);
}

export const intestazioneData = () => `_Misura eseguita il ${new Date().toLocaleString("it-IT")} su ${process.platform}, Node ${process.version}._`;
