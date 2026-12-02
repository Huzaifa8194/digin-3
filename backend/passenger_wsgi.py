"""Entry point for cPanel "Setup Python App" (Phusion Passenger).

In cPanel set:  Application startup file = passenger_wsgi.py
                Application Entry point  = application
"""
import os
import sys

APP_ROOT = os.path.dirname(os.path.abspath(__file__))

# cPanel "Application Manager" (no CloudLinux) starts the app with the server's
# own python3. If a virtualenv exists at <app>/venv, restart inside it so the
# installed requirements are used. On "Setup Python App" there is no such
# folder and this does nothing.
VENV = os.path.join(APP_ROOT, "venv")
INTERP = os.path.join(VENV, "bin", "python")
if os.path.exists(INTERP) and os.path.realpath(sys.prefix) != os.path.realpath(VENV):
    os.execl(INTERP, INTERP, *sys.argv)

if APP_ROOT not in sys.path:
    sys.path.insert(0, APP_ROOT)
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from config.wsgi import application  # noqa: E402,F401
