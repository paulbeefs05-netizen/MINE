// Funzioni comuni alle pagine di MINE: chiamate alle API, schermate e messaggi.

/** Chiama un'API del componente e restituisce il JSON; in caso di errore lancia un Error leggibile. */
export async function api(percorso, metodo = "GET", corpo) {
  const r = await fetch(percorso, {
    method: metodo,
    headers: corpo ? { "content-type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const testo = await r.text();
  const dati = testo ? JSON.parse(testo) : undefined;
  if (!r.ok) {
    const e = new Error(dati?.errore ?? `Errore ${r.status}`);
    e.dettagli = dati?.dettagli ?? [];
    throw e;
  }
  return dati;
}

/** Mostra la schermata indicata dall'hash dell'indirizzo (#nome?parametri). */
export function gestisciSchermate(predefinita, alCambio) {
  const mostra = () => {
    const [nome, query] = (location.hash.slice(1) || predefinita).split("?");
    const parametri = new URLSearchParams(query ?? "");
    document.querySelectorAll("section.schermata").forEach((s) => s.classList.toggle("visibile", s.id === nome));
    document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("attivo", a.getAttribute("href") === `#${nome}`));
    alCambio?.(nome, parametri);
  };
  window.addEventListener("hashchange", mostra);
  mostra();
}

/** Mostra un messaggio di esito in un elemento .messaggio */
export function messaggio(el, testo, tipo = "ok", dettagli = []) {
  el.className = `messaggio visibile ${tipo}`;
  el.innerHTML = esc(testo) + (dettagli.length ? `<ul>${dettagli.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : "");
}

export function nascondi(el) {
  el.className = "messaggio";
}

/** Protegge il testo inserito nell'HTML. */
export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function data(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" });
}

export function abbrevia(testo, n = 10) {
  const s = String(testo ?? "");
  return s.length > 2 * n + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s;
}

/** Etichette dei campi della micro-credenziale (le stesse di packages/common/src/tipi.ts). */
export const ETICHETTE = {
  givenName: "Nome",
  familyName: "Cognome",
  birthDate: "Data di nascita",
  title: "Titolo",
  learningOutcomes: "Risultati dell'apprendimento",
  workload: "Carico di lavoro (ECTS)",
  eqfLevel: "Livello EQF",
  assessment: "Tipo di valutazione",
  participation: "Forma di partecipazione",
  qualityAssurance: "Garanzia della qualità",
  grade: "Voto",
};
export const ORDINE_CAMPI = Object.keys(ETICHETTE);

export function valoreLeggibile(v) {
  if (Array.isArray(v)) return `<ul style="margin:0;padding-left:18px">${v.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  return esc(v);
}

/** Elenco dei dati in forma leggibile, nell'ordine dei campi della credenziale. */
export function elencoDati(dati) {
  const chiavi = ORDINE_CAMPI.filter((k) => k in dati).concat(Object.keys(dati).filter((k) => !ORDINE_CAMPI.includes(k)));
  if (!chiavi.length) return '<p class="tenue">Nessun dato</p>';
  return `<dl class="dati">${chiavi.map((k) => `<dt>${esc(ETICHETTE[k] ?? k)}</dt><dd>${valoreLeggibile(dati[k])}</dd>`).join("")}</dl>`;
}
