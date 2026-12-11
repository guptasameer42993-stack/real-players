# REAL PLAYERS

Free-entry e-sports tournament platform. Virtual coins and sponsor-funded prizes only.
**No deposits, withdrawals or paid entry.** `real_money_enabled` is `false` and paid entry is locked in the database.

## Files
| File | Purpose |
|---|---|
| `index.html` + `app.js` | Player site (login, tournaments, leaderboard, profile) |
| `admin.html` + `admin.js` | Admin panel |
| `config.js` | Your Supabase URL and anon key (the only file you edit) |
| `schema.sql` | Whole database: tables, security rules, functions (no demo data) |
| `seed_demo.sql` | OPTIONAL demo tournaments for a development project only. Never run on production |

## Part 1: Supabase
1. Go to https://supabase.com, create an account and click **New project**. Save the database password somewhere safe.
2. Wait until the project is ready. Open **SQL Editor** → **New query**.
3. Open `schema.sql`, copy everything, paste it into the editor and click **Run**. It must say "Success". Run it **once** on a fresh project. It contains no demo data; create your real tournaments in the admin panel.
4. Open **Project Settings → API**. Copy:
   - **Project URL**
   - **anon public** key
   Do **not** use or share the `service_role` key anywhere.
5. Open `config.js` and replace the two placeholder values:
   ```js
   window.RP_CONFIG={url:"https://xxxx.supabase.co",key:"YOUR_ANON_KEY"};
   ```
6. **Authentication → Providers → Email**: keep enabled. For quick testing you may turn off "Confirm email".
7. Optional: **Providers → Google** (needs a Google Cloud OAuth client ID and secret) and **Providers → Phone** (needs an SMS provider such as Twilio, which charges per SMS).

## Part 2: Netlify
**Easiest way (drag and drop)**
1. Unzip this project. Make sure `config.js` has your real values.
2. Go to https://app.netlify.com → **Add new site → Deploy manually**.
3. Drag the unzipped folder onto the page. Netlify gives you a URL like `https://your-site.netlify.app`.

**Or with GitHub:** push the folder to a repository, then **Add new site → Import an existing project**. Leave the build command empty and set the publish directory to `/`.

## Part 3: Connect Supabase to your site
1. In Supabase open **Authentication → URL Configuration**.
2. Set **Site URL** to your Netlify URL.
3. Under **Redirect URLs** add both:
   - `https://your-site.netlify.app/index.html`
   - `https://your-site.netlify.app/admin.html`
   (also the plain `https://your-site.netlify.app/`, which Google login and password-reset emails return to)

## Part 4: Create the first admin
1. Open your site and register a normal player account (**Login → Create account**).
2. In Supabase **SQL Editor** run (use your own username):
   ```sql
   update profiles set role='admin' where username='YOUR_USERNAME';
   ```
3. Open `https://your-site.netlify.app/admin.html` and log in with the same account.

## Part 5: Safety check
Run this in SQL Editor. `real_money_enabled` must be `false`:
```sql
select * from app_settings;
```
Never change it to `true` until you have legal and payment-provider approval and have built a separate payments module.

## Wallet
The Wallet tab shows the **virtual coin** balance, coin history and sponsor prize status. ADD MONEY and WITHDRAW are intentionally disabled and no payment code exists in this project.
Coins must never be made withdrawable. Any cash deposit/withdrawal needs legal clearance and a separate `payments` module first.

## Test checklist
1. Admin login works; a normal player account is shown "Access denied" on `admin.html`.
2. Admin creates a tournament. A player adds a Game UID in Profile and taps REQUEST UID VERIFICATION; the admin verifies it (Players → UID REQUESTS); then the player can tap **JOIN NOW**. Joining is blocked until the UID is verified.
3. Admin saves a result with a screenshot, then approves it. Points appear on the leaderboard and in the audit log.
4. A player cannot change points. In the browser console on the player site this must fail:
   `sb.from('profiles').update({points:9999}).eq('id',me.id)`
5. Ban a test player; they can no longer join tournaments.
6. Player saves a Game UID and taps REQUEST UID VERIFICATION; admin sees it under Players → UID REQUESTS and verifies it.
7. Player sends a complaint in Profile → Help & Support; admin answers it under Disputes.
8. Try **Forgot password** on the login screen and set a new password from the email link.

## Security notes
- The browser only ever holds the **anon** key. All protection is Row Level Security plus database functions that re-check admin rights.
- `admin.html` is a normal static page. Without an admin login it shows and changes nothing.
- Screenshots are stored in a private bucket and opened with short-lived links.
- Players confirm 18+ and the Terms before joining (self-declaration only, not real KYC).

## Legal reminder
Rules for online gaming in India are strict. Before launch, have a lawyer confirm your e-sports registration, age rules and how sponsors pay prizes. Prizes are recorded here but paid by sponsors outside the app.

## Open it on an Android phone
1. **Quick look (sample data only):** open the preview link you were given in Chrome on the phone. Login and admin need a database, so they do not work there.
2. **Real site:** finish Parts 1-4 above and deploy to Netlify. Open `https://your-site.netlify.app` in Chrome on the phone and register. Tap the Chrome menu → **Add to Home screen** to install it like an app.
3. Open `/admin.html` on a laptop or phone with the admin account.

## Tests included (`tests/`)
`tests/` holds the browser tests used to check this project (Playwright + Chromium): `t_demo.py`, `t_player.py`, `t_admin.py`.
They run the real pages in a phone-sized browser against `tests/stub.js`, a **simulated** Supabase that checks every call against `schema.sql` (tables, columns, function names/parameters, who may write what).
They do **not** run the SQL, Row Level Security, real login or Google/OTP. Test those on your real Supabase project using the checklist above.


## NEW SUPABASE PROJECT (read this first)
- Use ONLY the files in the `sql/` folder for the new Supabase project. Start with `sql/00_READ_ME_FIRST.txt` (exact order 01 to 10).
- `schema.sql` and `migrations/` in the main folder are the OLD versions. They are kept for reference. Do not run them on the new project.
- Put your new Supabase Project URL and key in `config.js` (the two `YOUR_...` values). That is why the site showed DEMO MODE: those values were still placeholders.
- Never put the secret / service_role key in any website file.
- Admin: after running the SQL, register on the site, then run `sql/admin_make_first_admin.sql` with your username.
- Room ID and password: the admin ticks "Publish room to players" when saving a tournament; players see it only if registered, 5 minutes before start.
