# Matal Studio — Secure Website + Admin Dashboard

This repository keeps the existing bilingual Matal website design and adds a protected `/admin` dashboard.

## Architecture

- Static bilingual website: `public/index.html`.
- Admin dashboard: `public/admin.html` (`/admin`).
- Server-side API: Cloudflare Pages Functions in `functions/api/[[path]].js`.
- Site content: Firebase Realtime Database at `/site`.
- Uploaded images: Cloudflare R2 bucket `matal-studio-images` (not Firebase Storage).
- Admin password and Firebase service-account JSON are Cloudflare encrypted secrets, never frontend code or GitHub files.
- The browser receives an HttpOnly, Secure, SameSite=Strict session cookie after server-side password verification.

## Important Firebase billing note

The Firebase project shown in the supplied configuration is on Spark. Cloud Storage for Firebase now requires the Blaze billing plan, so this project uses Cloudflare R2 for uploaded images instead. This avoids requiring Firebase Storage or putting image files into Realtime Database. R2 usage is subject to Cloudflare's current free-tier limits and pricing.

## 1. Prepare Firebase Realtime Database

In Firebase Console → Realtime Database → Rules, replace the temporary open write rules with the contents of `firebase-database.rules.json`:

```json
{
  "rules": {
    ".read": true,
    ".write": false
  }
}
```

The site content is stored at `/site`. Public visitors can read it, but browser clients cannot write. The server uses a Google service-account OAuth token to perform privileged writes.

In Firebase Console → Project settings → Service accounts → Generate new private key. Download the JSON file and keep it private. Do not put it in this repository, do not commit it to GitHub, and do not send it in chat.

## 2. Create Cloudflare resources

1. Create a Cloudflare account if needed.
2. In Workers & Pages → R2, create a bucket named exactly `matal-studio-images`.
3. Create a Pages project connected to this GitHub repository. Set the build output directory to `public`; leave the build command empty. The `functions` folder must stay at the repository root.
4. In the Pages project → Settings → Variables and Secrets, add these **Production secrets**:
   - `ADMIN_PASSWORD`: the admin passphrase you chose. It is stored only on the server, not in GitHub or browser code.
   - `SESSION_SECRET`: a long random value (at least 32 random bytes). Generate one with a password manager or a cryptographically secure generator.
   - `FIREBASE_SERVICE_ACCOUNT`: the entire downloaded service-account JSON as one secret value. Never add it to GitHub.
5. Confirm the R2 binding in the Pages project is named `MATAL_IMAGES` and points to bucket `matal-studio-images`. The `wrangler.toml` file declares this binding; if your dashboard asks you to add it manually, use that exact binding name and bucket.
6. Trigger a new deployment after configuring secrets and bindings.

Cloudflare Pages Functions read encrypted secrets through `context.env`. Do not put secrets in `wrangler.toml`, `.env` committed to Git, or client-side JavaScript.

## 3. Protect the login endpoint

In Cloudflare Security/WAF, create a rate-limiting rule for requests to `/api/login` (for example, challenge or block an IP after 5 failed/login requests within 1 minute). Keep HTTPS enabled. The login cookie is HttpOnly, Secure, SameSite=Strict and expires after 8 hours.

## 4. Connect the domain

After testing the generated `*.pages.dev` URL, add your custom domain in the Cloudflare Pages project's Custom domains section and follow its DNS instructions. Do not remove the current live-site DNS records until the new deployment has been tested and the domain cutover is planned.

## 5. Test

- Visit `/` and confirm the existing site renders.
- Visit `/admin`, enter the configured `ADMIN_PASSWORD`, and test add/edit/delete for services, portfolio projects and social links.
- Uploaded images are stored in R2 and referenced by URLs served through `/api/media/...`.
- Open the site in a private/incognito browser and confirm edits appear to visitors.
- Confirm an unauthenticated `PUT /api/content` and `POST /api/upload` return HTTP 401.

## Notes

- Firebase Web App config values are public identifiers; they are not server credentials.
- A service-account private key is highly privileged. Anyone who obtains it could gain administrative access to project resources. Keep it only as a Cloudflare encrypted secret and rotate it immediately if exposed.
- The supplied old temporary RTDB write rule must be replaced before launch.
- This repository is a deployment-ready starting point, but it must be connected to Cloudflare, the R2 bucket, and the Firebase service-account secret before the admin features can save content.
