# Put the Digiinn360 website on Vercel

An optional way to host the website, for example to test it before it goes on
cPanel. The cPanel zip and its guide (START-HERE) are not affected.

It is the same website and the same admin panel, with the same protection:
two-step admin login, lockout after wrong passwords, the anti-bot check on every
form, rate limits and strict security headers. Every request goes through the
website's own security code. Nothing is served around it.

The differences: on Vercel the database is **Postgres** (Vercel sets it up for
you), and settings are entered in Vercel instead of a `.env` file.

It takes about 20 minutes.

---

## What you need

- [ ] A **Vercel** account (vercel.com), signed in with the **GitHub** account
      that can see the website's repository.
- [ ] **Python 3.12** on your PC, for one setup step (Step 4).
- [ ] A phone with an **authenticator app** for the admin login.
- [ ] Two-step login turned on for your Vercel and GitHub accounts. Anyone who
      gets into those accounts controls the website.

---

## Step 1. Import the project

1. In Vercel, click **Add New** > **Project**.
2. Find the website's GitHub repository and click **Import**.
3. Leave **Framework Preset** on *Other* and **Root Directory** as it is. The
   file `vercel.json` in the repository sets up everything else.
4. Click **Deploy**.

The website shows an error page until you finish Step 5. That is expected.

## Step 2. Add the database

1. In your project, open the **Storage** tab and click **Create Database**.
2. Choose **Neon** (Postgres) and click **Continue**.
3. **Region:** choose **Singapore** (the website runs in Singapore, close to Pakistan).
4. Connect it to the project for the **Production** environment.

Vercel now adds the setting `DATABASE_URL` to the project by itself.

## Step 3. Add the secret key

On your PC, open PowerShell and run this to make a random key:

```
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

In Vercel: **Settings** > **Environment Variables** > **Add**:

| Field | What to enter |
|---|---|
| Key | `DJANGO_SECRET_KEY` |
| Value | the key you just made |
| Environments | Production |
| Sensitive | turned on |

Click **Save**. Never share this key or reuse it on cPanel.

## Step 4. Create the tables and your admin account

Do this once, from your PC, in the website's project folder (the folder that has
`vercel.json` in it).

**a.** Copy the database address: in Vercel, open **Storage** > your database,
find **DATABASE_URL** (click **Show secret**), and copy its value.

**b.** In PowerShell, in the project folder, run:

```
python -m pip install uv
```

```
python -m uv run --frozen python tools/vercel_setup.py
```

**c.** It asks you to paste the DATABASE_URL (nothing appears while you paste;
that is normal). Then it creates the tables and asks for your admin account:
username, email and a password of at least 12 characters. This is your
**superuser** (main admin account).

Nothing is saved on your PC.

## Step 5. Deploy again

In Vercel, open **Deployments**, click the **⋯** menu on the latest one, and
choose **Redeploy**. From now on, every push to the `main` branch on GitHub
deploys automatically.

## Step 6. Check that everything works

1. Open `https://<your-project>.vercel.app`. The website appears.
2. Open `https://<your-project>.vercel.app/digibe/` and log in. The first time,
   scan the QR code with your authenticator app, type the 6-digit code, and
   save the 10 backup codes.
3. Send a test message from the **Contact** page. It appears in the admin under **Leads**.

---

## Optional settings

Add these in **Settings** > **Environment Variables** (Production), then redeploy.

| Key | What it does |
|---|---|
| `DJANGO_ALLOWED_HOSTS` | Your own domain once you add it in **Settings** > **Domains**, for example `digiinn360.com,www.digiinn360.com`. Vercel's own addresses work without this |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL` | Email alerts for new messages, same values as on cPanel (START-HERE, "Email alerts") |
| `ADMIN_ALLOWED_IPS` | Only these internet addresses can open the admin panel |
| `DJANGO_ADMIN_PATH` | A different admin address than `/digibe/` |

---

## Keep it safe on Vercel

- [ ] **Deployment Protection:** in **Settings** > **Deployment Protection**,
      keep **Vercel Authentication** on for preview deployments, so test
      versions are not public.
- [ ] **Environment variables:** keep them on *Production* only and marked
      *Sensitive*.
- [ ] **Firewall:** in the **Firewall** tab, turn on bot protection. If the site
      is ever under attack, turn on **Attack Challenge Mode** (and off again
      afterwards). If your plan offers rate limiting, add a rule for paths
      starting with `/digibe/login` and `/api/leads/`.
- [ ] **People:** only give team access to people who need it, and remove them
      when they leave.
- [ ] Do the account and email steps in **SECURITY.md** too (they apply to any host).

---

## Updating the website

Push the changes to `main` on GitHub; Vercel deploys them. If an update changes
the database, run Step 4b again (it only adds what is missing, and skips the
admin account if one exists).

---

## If something goes wrong

Commands below run in PowerShell, in the project folder. Each one asks for the
DATABASE_URL first.

| Problem | What to do |
|---|---|
| Error page on every page | Steps 2 and 3 are not done, or you did not redeploy (Step 5). Vercel > **Logs** shows the reason |
| Error when sending a form or opening the admin | The tables are missing: do Step 4 |
| "Bad Request (400)" on your own domain | Add the domain to `DJANGO_ALLOWED_HOSTS` and redeploy |
| Locked out after wrong passwords | Wait 30 minutes, or run `python -m uv run --frozen python tools/vercel_setup.py axes_reset` |
| Lost the phone with the authenticator app | Use a backup code. Or run `python -m uv run --frozen python tools/vercel_setup.py reset_2fa USERNAME` |
| Forgot the admin password | Run `python -m uv run --frozen python tools/vercel_setup.py changepassword USERNAME` |

---

## For your IT person: how Vercel differs from cPanel

| | cPanel | Vercel |
|---|---|---|
| Entry point | `passenger_wsgi.py` | `api/index.py` (every request is rewritten to it, see `vercel.json`) |
| Database | MySQL / MariaDB | Postgres (Neon), TLS required (`sslmode=require` enforced) |
| Cache (rate limits, used CAPTCHA puzzles) | files in `var/cache` | the database, shared by every instance |
| Visitor IP | `REMOTE_ADDR` (or Cloudflare's header) | `X-Forwarded-For`, which Vercel overwrites so visitors cannot fake it |
| Settings | `.env` file | Vercel environment variables (a `.env` file is ignored on Vercel) |
| Logs | `logs/*.log` | Vercel > Logs |
| Static files | served by Django (WhiteNoise) | the same; fingerprinted `/assets/` files are then cached by Vercel's CDN with their security headers |
| Python packages | `backend/requirements.txt` (with checksums) | `uv.lock` (with checksums), same versions plus the Postgres driver |

`.vercelignore` keeps secrets and local files out of uploads made with the
Vercel CLI, and the build refuses to run if a `.env` or database file is present.
