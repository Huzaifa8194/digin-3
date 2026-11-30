"""One-time database setup for the Vercel deployment. Run it from your PC, in the
project folder (uv installs the exact packages from uv.lock first):

    python -m uv run --frozen python tools/vercel_setup.py

It asks for the Postgres connection string (Vercel > Storage > your database >
".env.local" tab > DATABASE_URL), creates the tables, and creates the first admin
account (superuser). Run it again after updates that change the database; it
only adds what is missing. Nothing is saved on your PC.

Add a command to run just that instead: changepassword USERNAME, reset_2fa
USERNAME, axes_reset (unlock after wrong passwords) or createsuperuser.
"""
from __future__ import annotations

import os
import secrets
import sys
from getpass import getpass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"


def main() -> None:
    print("Digiinn360: Vercel database setup\n")
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        url = getpass("Paste DATABASE_URL (nothing appears while you paste), then press Enter: ").strip()
    if not url.startswith(("postgres://", "postgresql://")):
        sys.exit("That does not look like a Postgres connection string (postgresql://...).")

    # Same settings as on Vercel, without touching any local .env values.
    os.environ.update(
        {
            "DATABASE_URL": url,
            "DB_ENGINE": "postgres",
            "HOSTING": "vercel",
            "DJANGO_DEBUG": "false",
            "DJANGO_ALLOWED_HOSTS": "localhost",
            # Only for this one-off run: the setup signs nothing and stores no secrets.
            "DJANGO_SECRET_KEY": secrets.token_urlsafe(64),
            "DJANGO_SETTINGS_MODULE": "config.settings",
            "DJANGO_ENV_FILE": str(ROOT / ".no-local-env"),  # ignore backend/.env (cPanel / dev settings)
        }
    )
    sys.path.insert(0, str(BACKEND))
    import django

    django.setup()
    from django.contrib.auth import get_user_model
    from django.core.management import call_command

    if len(sys.argv) > 1:
        # A one-off admin command against the Vercel database, e.g.
        #   ... tools/vercel_setup.py changepassword USERNAME
        #   ... tools/vercel_setup.py reset_2fa USERNAME
        #   ... tools/vercel_setup.py axes_reset
        allowed = {"changepassword", "reset_2fa", "axes_reset", "createsuperuser", "migrate"}
        if sys.argv[1] not in allowed:
            sys.exit(f"Unknown command. Use one of: {', '.join(sorted(allowed))}")
        call_command(sys.argv[1], *sys.argv[2:])
        return

    print("[1/3] Creating / updating tables")
    call_command("migrate", interactive=False, verbosity=1)
    call_command("createcachetable", verbosity=0)
    from leads.models import SiteSettings

    SiteSettings.load()

    print("[2/3] Admin account")
    if get_user_model().objects.filter(is_superuser=True).exists():
        print("      an admin account already exists, skipping")
    elif os.environ.get("DJANGO_SUPERUSER_USERNAME") and os.environ.get("DJANGO_SUPERUSER_PASSWORD"):
        call_command("createsuperuser", interactive=False)  # unattended (DJANGO_SUPERUSER_* set)
        print("      created admin user", os.environ["DJANGO_SUPERUSER_USERNAME"])
    else:
        print("      create the first admin account (password: at least 12 characters)")
        call_command("createsuperuser")

    print("[3/3] Done. Open https://<your-project>.vercel.app/digibe/ and log in.")


if __name__ == "__main__":
    main()
