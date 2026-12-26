// Before anything is drawn: someone already signed in gets the same first page with their own shop on top. See home.js
try { for (const k of ['matalmenu_auth', 'matalcard_trial_auth']) if (JSON.parse(localStorage[k] || '{}').access_token) document.documentElement.classList.add('signed'); } catch {}
