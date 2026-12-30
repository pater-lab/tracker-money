// Il Client ID non è una password: identifica l'app e può stare nel codice pubblico.
// Il "Client secret" invece non serve e non va mai messo qui.
export const CLIENT_ID = '146020656286-lmauuhg7ar6r7nsl1uu1f4252ot9n1l6.apps.googleusercontent.com';

// Permesso minimo: solo i file creati da questa app, non il resto di Drive.
export const SCOPE = 'https://www.googleapis.com/auth/drive.file';

export const SHEET_TITLE = 'Tracker spese';
export const APP_TAG = 'tracker-spese-v1'; // etichetta nascosta con cui l'app ritrova il suo foglio

export const PAYDAY = 25;                  // se cade nel weekend vale il venerdì prima
export const SALARY = 'Stipendio';         // questa entrata fa partire il mese nuovo
export const INCOME = [SALARY, 'Altro'];

// Ordine in cui compaiono le categorie. Quelle che non sono qui vanno prima di Extra.
export const CATEGORY_ORDER = ['Spesa', 'Macchina', 'Trasporti', 'Cibo fuori', 'Cibo lavoro', 'Attività', 'Attività generali', 'Tempo libero', 'Viaggi', 'Regali', 'Salute', 'Extra'];

// Categorie di partenza, generiche. Quelle personali si scrivono nell'app e restano nel foglio.
export const DEFAULT_CATEGORIES = ['Spesa', 'Trasporti', 'Cibo fuori', 'Salute', 'Tempo libero', 'Extra'];
