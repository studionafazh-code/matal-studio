// Before anything is drawn: someone already signed in sees their shops, not the introduction.
try { for (const k of ['matalmenu_auth', 'matalcard_trial_auth']) if (JSON.parse(localStorage[k] || '{}').access_token) document.documentElement.classList.add('signed'); } catch {}
