// Il Client ID non è una password: identifica l'app e può stare nel codice pubblico.
// Il "Client secret" invece non serve e non va mai messo qui.
export const CLIENT_ID = '';

// Permesso minimo: solo i file creati da questa app, non il resto di Drive.
export const SCOPE = 'https://www.googleapis.com/auth/drive.file';

export const SHEET_TITLE = 'Tracker spese (prova)';
export const TAB = 'Movimenti';
export const COLUMNS = ['id', 'data', 'tipo', 'categoria', 'importo', 'commento'];
