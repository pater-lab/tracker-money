// Accesso Google. Il token vive solo in memoria: chiusa l'app, sparisce.
import { CLIENT_ID, SCOPE } from './config.js';

const GSI = 'https://accounts.google.com/gsi/client';
let client;
let token = null;
let expiresAt = 0;

export async function loadGoogle() {
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GSI;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Google non raggiungibile. Controlla la connessione.'));
    document.head.append(s);
  });
  client = google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPE, callback: () => {} });
}

// Da chiamare dentro un tocco dell'utente, altrimenti il browser blocca la finestra.
export function getToken() {
  if (token && Date.now() < expiresAt) return Promise.resolve(token);
  return new Promise((resolve, reject) => {
    client.callback = (r) => {
      if (r.error) return reject(new Error(`Accesso non riuscito (${r.error}).`));
      if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) {
        return reject(new Error('Manca il permesso sui file: riprova e lascia la spunta attiva.'));
      }
      token = r.access_token;
      expiresAt = Date.now() + (Number(r.expires_in) - 60) * 1000;
      resolve(token);
    };
    client.error_callback = (e) => reject(new Error(
      e.type === 'popup_failed_to_open' ? 'Il browser ha bloccato la finestra di Google.'
        : e.type === 'popup_closed' ? 'Finestra di Google chiusa prima di finire.'
          : `Accesso non riuscito (${e.type}).`));
    client.requestAccessToken({ prompt: '' });
  });
}

export function forgetToken() { token = null; expiresAt = 0; }
