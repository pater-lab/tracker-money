// Accesso Google. Il token vive solo in memoria: chiusa l'app, sparisce.
import { CLIENT_ID, SCOPE } from './config.js';

const GSI = 'https://accounts.google.com/gsi/client';
let loading, client, waiting;
let token = null, expiresAt = 0;

export function loadGoogle() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GSI;
    s.onload = () => {
      client = google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPE, callback: () => {} });
      resolve();
    };
    s.onerror = () => { s.remove(); loading = null; reject(new Error('Google non raggiungibile. Controlla la connessione.')); };
    document.head.append(s);
  });
  return loading;
}

export const hasToken = () => Boolean(token) && Date.now() < expiresAt;
export function forgetToken() { token = null; expiresAt = 0; }

// Senza token valido apre la finestra di Google: va chiamata dentro un tocco, altrimenti il browser la blocca.
export async function getToken(email) {
  if (hasToken()) return token;
  if (!client) await loadGoogle();
  waiting?.(new Error('Accesso ripreso da un altro tocco.'));
  return new Promise((resolve, reject) => {
    waiting = reject;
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
    // L'email già usata evita di dover scegliere ogni volta tra più account.
    client.requestAccessToken({ prompt: '', ...(email && { login_hint: email }) });
  });
}
