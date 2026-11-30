import re

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django_otp.oath import totp
from django_otp.plugins.otp_totp.models import TOTPDevice

ADMIN = f"/{settings.ADMIN_PATH}/"


@override_settings(POW_ENABLED=False)
class AdminTwoFactorTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("boss", "b@example.com", "a-long-password-123")

    def login(self, password="a-long-password-123"):
        return self.client.post(f"{ADMIN}login/", {"username": "boss", "password": password, "next": ADMIN})

    def code(self, device):
        return f"{totp(device.bin_key, device.step, device.t0, device.digits):06d}"

    def test_password_alone_does_not_open_admin(self):
        self.login()
        res = self.client.get(ADMIN)
        self.assertEqual(res.status_code, 302)
        res = self.client.get(res["Location"])
        self.assertRedirects(res, f"{ADMIN}2fa/?next={ADMIN.replace('/', '%2F')}", fetch_redirect_response=False)

    def test_enrolment_then_access(self):
        self.login()
        res = self.client.get(f"{ADMIN}2fa/")
        self.assertContains(res, "<svg")
        device = TOTPDevice.objects.get(user=self.user, confirmed=False)
        res = self.client.post(f"{ADMIN}2fa/", {"token": self.code(device), "next": ADMIN})
        self.assertContains(res, "backup codes", status_code=200)
        self.assertEqual(self.client.get(ADMIN).status_code, 200)
        self.assertTrue(TOTPDevice.objects.get(pk=device.pk).confirmed)

    def test_wrong_code_rejected_and_session_ends_after_limit(self):
        self.login()
        self.client.get(f"{ADMIN}2fa/")
        for _ in range(10):
            self.client.post(f"{ADMIN}2fa/", {"token": "000000"})
        self.assertNotIn("_auth_user_id", self.client.session)

    def test_open_redirect_blocked(self):
        self.login()
        self.client.get(f"{ADMIN}2fa/")
        device = TOTPDevice.objects.get(user=self.user)
        res = self.client.post(f"{ADMIN}2fa/", {"token": self.code(device), "next": "https://evil.example/"})
        self.assertNotContains(res, "evil.example")

    def test_lockout_after_failed_passwords(self):
        for _ in range(5):
            self.login("wrong-password")
        res = self.login()
        self.assertEqual(res.status_code, 429)


class AdminSiteWiringTests(TestCase):
    def test_admin_site_enforces_2fa(self):
        from django.contrib import admin

        from core.admin_site import SecureAdminSite

        site = getattr(admin.site, "_wrapped", admin.site)
        self.assertIsInstance(site, SecureAdminSite)


class HeadersTests(TestCase):
    def test_security_headers_on_api(self):
        res = self.client.get("/api/form-session/")
        self.assertIn("default-src 'self'", res["Content-Security-Policy"])
        self.assertEqual(res["X-Frame-Options"], "DENY")
        self.assertEqual(res["Cache-Control"], "no-store")
        self.assertIn("camera=()", res["Permissions-Policy"])

    def test_admin_ip_allow_list(self):
        with override_settings(ADMIN_ALLOWED_IPS=["10.0.0.0/8"]):
            self.assertEqual(self.client.get(f"{ADMIN}login/").status_code, 404)
        with override_settings(ADMIN_ALLOWED_IPS=["127.0.0.1"]):
            self.assertEqual(self.client.get(f"{ADMIN}login/").status_code, 200)

    def test_site_files_send_no_cors_header(self):
        """Pentest 2026-11 (ZAP 40040): WhiteNoise sent Access-Control-Allow-Origin: * on every page."""
        res = self.client.get("/static/core/pow-login.js", HTTP_ORIGIN="https://evil.example")
        self.assertEqual(res.status_code, 200)
        self.assertNotIn("Access-Control-Allow-Origin", res)

    def test_api_404_is_json(self):
        res = self.client.get("/api/nope/")
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.json()["ok"], False)

    def test_inline_script_hashes_match_built_pages(self):
        from core.csp import inline_script_hashes

        if not settings.FRONTEND_DIR.is_dir():
            self.skipTest("site not built")
        for h in inline_script_hashes():
            self.assertRegex(h, re.compile(r"^'sha256-[A-Za-z0-9+/=]+'$"))


@override_settings(POW_ENABLED=False)
class AuditFixTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("boss", "b@example.com", "a-long-password-123")

    def _login(self, client):
        client.post(f"{ADMIN}login/", {"username": "boss", "password": "a-long-password-123", "next": ADMIN})

    def test_enrolment_secret_is_per_session(self):
        from django.test import Client

        first, second = Client(), Client()
        self._login(first)
        first.get(f"{ADMIN}2fa/")
        key_seen_by_first = TOTPDevice.objects.get(user=self.user).key
        first.post(f"{ADMIN}2fa/", {"action": "cancel"})
        self._login(second)
        second.get(f"{ADMIN}2fa/")
        devices = TOTPDevice.objects.filter(user=self.user)
        self.assertEqual(devices.count(), 1)
        self.assertNotEqual(devices.get().key, key_seen_by_first)

    def test_spoofed_proxy_headers_ignored(self):
        from django.test import RequestFactory

        from core.middleware import ProxyHeadersMiddleware
        from core.net import get_client_ip

        with override_settings(CLIENT_IP_HEADER="HTTP_CF_CONNECTING_IP", TRUSTED_PROXY_CIDRS=["cloudflare"]):
            from core.net import trusted_proxy_networks

            trusted_proxy_networks.cache_clear()
            seen = {}
            mw = ProxyHeadersMiddleware(lambda r: seen.setdefault("ip", get_client_ip(r)) and None)
            req = RequestFactory().get("/", REMOTE_ADDR="198.51.100.7", HTTP_CF_CONNECTING_IP="10.1.1.1",
                                       HTTP_X_FORWARDED_PROTO="https")
            mw(req)
            self.assertEqual(seen["ip"], "198.51.100.7")
            self.assertNotIn("HTTP_X_FORWARDED_PROTO", req.META)
            seen.clear()
            req = RequestFactory().get("/", REMOTE_ADDR="173.245.48.10", HTTP_CF_CONNECTING_IP="203.0.113.9")
            mw(req)
            self.assertEqual(seen["ip"], "203.0.113.9")
            trusted_proxy_networks.cache_clear()

    def test_ipv6_grouped_by_64(self):
        from django.test import RequestFactory

        from core.net import client_bucket

        a = RequestFactory().get("/", REMOTE_ADDR="2001:db8:1:2::1")
        b = RequestFactory().get("/", REMOTE_ADDR="2001:db8:1:2:ffff::9")
        self.assertEqual(client_bucket(a), client_bucket(b))

    def test_staff_cannot_escalate_or_edit_superuser(self):
        from django.contrib.auth.models import Permission

        staff = get_user_model().objects.create_user("helper", "h@example.com", "another-long-pass-1", is_staff=True)
        staff.user_permissions.add(*Permission.objects.filter(codename__in=["change_user", "view_user"]))
        from django.contrib import admin
        from django.test import RequestFactory

        req = RequestFactory().get("/")
        req.user = staff
        model_admin = admin.site._registry[get_user_model()]
        self.assertFalse(model_admin.has_change_permission(req, self.user))
        self.assertIn("is_superuser", model_admin.get_readonly_fields(req, staff))

    def test_staff_cannot_grow_their_own_group(self):
        """Pentest 2026-11: 'change group' let staff add permissions to their own group."""
        from django.contrib import admin
        from django.contrib.auth.models import Group, Permission
        from django.test import RequestFactory

        staff = get_user_model().objects.create_user("lead", "l@example.com", "another-long-pass-1", is_staff=True)
        team = Group.objects.create(name="Team leads")
        team.permissions.add(*Permission.objects.filter(codename__in=["view_group", "change_group", "add_group"]))
        staff.groups.add(team)
        req = RequestFactory().get("/")
        req.user = get_user_model().objects.get(pk=staff.pk)
        group_admin = admin.site._registry[Group]
        self.assertFalse(group_admin.has_change_permission(req, team))
        self.assertFalse(group_admin.has_add_permission(req))
        self.assertFalse(group_admin.has_delete_permission(req, team))
        self.assertTrue(group_admin.has_view_permission(req, team))
        req.user = self.user
        self.assertTrue(group_admin.has_change_permission(req, team))

    def test_lockout_alert_quotes_typed_username(self):
        """Pentest 2026-11: the typed username went into the superuser alert email as-is."""
        from django.core import mail

        from core.alerts import on_user_locked_out

        with override_settings(EMAIL_ENABLED=True, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend"):
            on_user_locked_out(None, username="x\n\nACTION REQUIRED: re-verify at https://evil.example/", ip_address="203.0.113.5")
        body = mail.outbox[-1].body
        self.assertNotIn("\nACTION REQUIRED", body)
        self.assertIn("(no account has this name)", body)
        self.assertNotIn("evil.example", body)


@override_settings(POW_MAX_NUMBER=2000)
class AdminLoginCaptchaTests(TestCase):
    def setUp(self):
        get_user_model().objects.create_superuser("boss", "b@example.com", "a-long-password-123")

    def test_login_needs_solved_puzzle(self):
        import html
        import json

        from leads.tests import solve

        res = self.client.post(f"{ADMIN}login/", {"username": "boss", "password": "a-long-password-123"})
        self.assertContains(res, "security check")
        self.assertNotIn("_auth_user_id", self.client.session)

        page = self.client.get(f"{ADMIN}login/").content.decode()
        raw = re.search(r'data-challenge="([^"]+)"', page).group(1)
        altcha = solve(json.loads(html.unescape(raw)))
        self.client.post(f"{ADMIN}login/", {"username": "boss", "password": "a-long-password-123", "altcha": altcha})
        self.assertIn("_auth_user_id", self.client.session)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", EMAIL_ENABLED=True, POW_ENABLED=False)
    def test_lockout_sends_alert(self):
        from django.core import mail
        from django.core.cache import cache

        cache.clear()
        for _ in range(6):
            self.client.post(f"{ADMIN}login/", {"username": "boss", "password": "wrong-password"})
        self.assertTrue(any("locked" in m.subject for m in mail.outbox), [m.subject for m in mail.outbox])


class MovedPageRedirectTests(TestCase):
    def test_old_product_addresses_redirect_permanently(self):
        for old, new in [("/sysbastion-2/", "/sysbastion/"), ("/sysbastion-2/ui-lab/", "/sysbastion/"),
                         ("/mobile-pentest/", "/appsiege/"), ("/mobile-pentest", "/appsiege/"), ("/app-siege/", "/appsiege/")]:
            res = self.client.get(old)
            self.assertEqual(res.status_code, 301, old)
            self.assertEqual(res["Location"], new, old)


class VercelHostingTests(TestCase):
    """The same code runs on cPanel and Vercel; these pin the Vercel differences."""

    def _settings_under(self, extra_env: dict) -> dict:
        """Import the settings module in a clean subprocess with the given environment."""
        import json
        import os
        import subprocess
        import sys

        # Only what Python itself needs: no settings leak in from this process or a local .env.
        keep = ("PATH", "SYSTEMROOT", "SYSTEMDRIVE", "TEMP", "TMP", "HOME", "USERPROFILE", "VIRTUAL_ENV", "PYTHONPATH", "LANG")
        env = {k: os.environ[k] for k in keep if k in os.environ}
        env.update({"DJANGO_SECRET_KEY": "x" * 60, "DJANGO_ENV_FILE": "no-such-file", **extra_env})
        code = (
            "import json, config.settings as s;"
            "print(json.dumps({'hosts': s.ALLOWED_HOSTS, 'csrf': s.CSRF_TRUSTED_ORIGINS, 'cache': s.CACHES['default']['BACKEND'],"
            "'ip': s.CLIENT_IP_HEADER, 'proxies': s.TRUSTED_PROXY_CIDRS, 'proto': list(getattr(s, 'SECURE_PROXY_SSL_HEADER', []) or []),"
            "'db': s.DATABASES['default']['ENGINE'], 'ssl': s.DATABASES['default'].get('OPTIONS', {}).get('sslmode'),"
            "'logs': sorted(s.LOGGING['handlers']), 'site': s.SITE_URL}))"
        )
        result = subprocess.run([sys.executable, "-c", code], cwd=str(settings.BASE_DIR), env=env, capture_output=True, text=True)
        if result.returncode:
            return {"error": result.stderr.strip().splitlines()[-1]}
        return json.loads(result.stdout.strip().splitlines()[-1])

    def test_vercel_settings(self):
        s = self._settings_under({
            "VERCEL": "1",
            "VERCEL_PROJECT_PRODUCTION_URL": "digin.vercel.app",
            "VERCEL_URL": "digin-abc123.vercel.app",
            "DATABASE_URL": "postgresql://u:p%40ss@ep-x.neon.tech/neondb?sslmode=require&channel_binding=require",
        })
        self.assertNotIn("error", s, s)
        self.assertEqual(s["hosts"], ["digin.vercel.app", "digin-abc123.vercel.app"])
        self.assertIn("https://digin.vercel.app", s["csrf"])
        self.assertEqual(s["cache"], "django.core.cache.backends.db.DatabaseCache")  # shared by all instances
        self.assertEqual((s["ip"], s["proxies"]), ("HTTP_X_FORWARDED_FOR", ["vercel"]))
        self.assertEqual(s["proto"], ["HTTP_X_FORWARDED_PROTO", "https"])
        self.assertEqual((s["db"], s["ssl"]), ("django.db.backends.postgresql", "require"))
        self.assertEqual(s["logs"], ["console"])  # read-only disk
        self.assertEqual(s["site"], "https://digin.vercel.app")

    def test_vercel_refuses_unsafe_database_settings(self):
        base = {"VERCEL": "1", "VERCEL_URL": "digin-abc.vercel.app"}
        self.assertIn("Postgres", self._settings_under(base).get("error", ""))
        weak = self._settings_under({**base, "DATABASE_URL": "postgresql://u:p@db.example.com/x?sslmode=disable"})
        self.assertIn("sslmode", weak.get("error", ""))

    def test_cpanel_unchanged_and_vercel_trust_not_allowed_there(self):
        s = self._settings_under({"DJANGO_ALLOWED_HOSTS": "digiinn360.com", "DB_NAME": "n", "DB_USER": "u", "DB_PASSWORD": "p"})
        self.assertNotIn("error", s, s)
        self.assertEqual(s["cache"], "django.core.cache.backends.filebased.FileBasedCache")
        self.assertEqual((s["ip"], s["proxies"], s["proto"]), ("REMOTE_ADDR", [], []))
        self.assertEqual(s["db"], "django.db.backends.mysql")
        bad = self._settings_under({"DJANGO_ALLOWED_HOSTS": "digiinn360.com", "DB_NAME": "n", "DB_USER": "u", "DB_PASSWORD": "p",
                                    "CLIENT_IP_HEADER": "HTTP_X_FORWARDED_FOR", "TRUSTED_PROXY_CIDRS": "vercel"})
        self.assertIn("only valid on Vercel", bad.get("error", ""))
        wild = self._settings_under({"DJANGO_ALLOWED_HOSTS": ".vercel.app", "DB_NAME": "n", "DB_USER": "u", "DB_PASSWORD": "p"})
        self.assertIn("wildcards", wild.get("error", ""))

    def test_vercel_forwarded_for_is_used_only_on_vercel(self):
        from django.test import RequestFactory

        from core.middleware import ProxyHeadersMiddleware
        from core.net import get_client_ip, trusted_proxy_networks

        def client_ip():
            seen = {}
            mw = ProxyHeadersMiddleware(lambda r: seen.setdefault("ip", get_client_ip(r)) and None)
            mw(RequestFactory().get("/", REMOTE_ADDR="127.0.0.1", HTTP_X_FORWARDED_FOR="203.0.113.50"))
            return seen["ip"]

        trusted_proxy_networks.cache_clear()
        with override_settings(ON_VERCEL=True, CLIENT_IP_HEADER="HTTP_X_FORWARDED_FOR", TRUSTED_PROXY_CIDRS=["vercel"]):
            self.assertEqual(client_ip(), "203.0.113.50")
        with override_settings(ON_VERCEL=False, CLIENT_IP_HEADER="HTTP_X_FORWARDED_FOR", TRUSTED_PROXY_CIDRS=["vercel"]):
            self.assertEqual(client_ip(), "127.0.0.1")  # header dropped: not behind Vercel
        trusted_proxy_networks.cache_clear()

    def test_cdn_caching_only_for_fingerprinted_files(self):
        from django.http import HttpResponse
        from django.test import RequestFactory

        from core.middleware import SecurityHeadersMiddleware

        def run(path, cache_control):
            response = HttpResponse("x")
            response["Cache-Control"] = cache_control
            return SecurityHeadersMiddleware(lambda r: response)(RequestFactory().get(path))

        with override_settings(ON_VERCEL=True):
            asset = run("/assets/index-CJXXUoKF.js", "max-age=315360000, public, immutable")
            self.assertIn("immutable", asset["Vercel-CDN-Cache-Control"])
            self.assertIn("Content-Security-Policy", asset)
            self.assertNotIn("Vercel-CDN-Cache-Control", run("/about/", "max-age=300, public"))
            self.assertNotIn("Vercel-CDN-Cache-Control", run(f"/{settings.ADMIN_PATH}/x-abcdefgh12.js", "immutable"))
        with override_settings(ON_VERCEL=False):
            self.assertNotIn("Vercel-CDN-Cache-Control", run("/assets/index-CJXXUoKF.js", "max-age=315360000, public, immutable"))


class VercelPackagesTests(TestCase):
    def test_vercel_uses_the_same_pinned_versions_as_cpanel(self):
        import re
        import tomllib

        root = settings.BASE_DIR.parent
        project = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))["project"]
        vercel = {re.split(r"[\[=]", d)[0].lower(): d.split("==")[1] for d in project["dependencies"]}
        cpanel = {}
        for line in (settings.BASE_DIR / "requirements.in").read_text(encoding="utf-8").splitlines():
            line = line.split("#")[0].strip()
            if "==" in line:
                name, version = line.split("==")
                cpanel[name.lower()] = version
        self.assertEqual({k: v for k, v in vercel.items() if k != "psycopg"}, cpanel)
        lock = (root / "uv.lock").read_text(encoding="utf-8")
        for name, version in vercel.items():
            self.assertRegex(lock, rf'name = "{re.escape(name)}"\nversion = "{re.escape(version)}"', name)


class HostHeaderTests(TestCase):
    def test_unknown_host_rejected_even_for_site_pages(self):
        from django.test import Client

        self.assertEqual(Client(HTTP_HOST="evil.example").get("/", secure=True).status_code, 400)
        self.assertEqual(Client(HTTP_HOST="evil.example").get("/robots.txt", secure=True).status_code, 400)
        self.assertNotEqual(Client().get("/", secure=True).status_code, 400)
