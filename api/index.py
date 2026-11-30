"""Vercel entry point: the whole site (pages, admin and form API) is one Django app.

vercel.json sends every request here, so Django adds the same security headers,
CAPTCHA, rate limits and two-step admin login as on cPanel.
Do not add other .py files to this folder: Vercel turns each one into a public function.
"""
import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
os.environ.setdefault("HOSTING", "vercel")

from config.wsgi import application  # noqa: E402

app = application
