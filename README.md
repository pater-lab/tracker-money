# Tracker spese

Web app installabile (PWA) per tracciare spese ed entrate. I dati stanno in un foglio Google privato di chi la usa e in una copia sul dispositivo: qui c'è solo il codice.

- `js/calc.js` calcoli e regole del periodo (da stipendio a stipendio). Le spese fisse sono righe di tipo `fissa`: una conferma per mese, a zero se saltata
- `js/store.js` copia sul dispositivo e coda di invio
- `js/sheet.js`, `js/sync.js`, `js/auth.js` foglio, sincronizzazione, accesso Google
- `js/views.js`, `js/entry.js`, `js/orbs.js` (sfere), `js/icons.js` (icone e colori), `style.css` schermate e grafica
- `js/chart.js` grafici: spese giorno per giorno e totale messo da parte nell'anno
- `js/import.js` import di movimenti da un file, letto solo sul dispositivo
- `js/config.js` impostazioni

Prima di pubblicare: `node tools/versione.mjs`, poi `npm test` (serve Playwright).
Carattere: Instrument Sans, in versione stretta per i numeri, licenza SIL OFL (`fonts/OFL.txt`).
