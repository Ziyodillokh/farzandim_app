"""infra/restore-server.sh dagi nginx shabloni nginx_switch.py bilan mosligini tekshiradi.

Yangi serverda birinchi deploy-landing konfigni O'ZGARTIRMASLIGI ("allaqachon sozlangan",
exit 3) va SwitchError bermasligi kerak. nginx_switch.py dagi _root_body/_file_body
o'zgarsa, restore shabloni ham yangilanishi shart — aks holda shu test yiqiladi.

Ishga tushirish: python3 -m unittest discover -s website/tests
"""
import re
import sys
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "website" / "deploy"))
import nginx_switch as ns  # noqa: E402

SCRIPT = REPO / "infra" / "restore-server.sh"
ROOT = "/var/www/parvoz-site"
DOMAIN = "farzandimedu.uz"
BASE = "/home/farzandim/new-platform"
# deploy-landing.yml stage'ga qo'shadigan (repo'da yo'q) yo'llar ham hisobga olinsin
STAGED_EXTRA = [
    "school/index.html", "school/login/index.html", "school/_next/static/app.js",
    "maktab/index.html", "maktab/login/index.html", "monitoring/index.html",
    "monitoring/login/index.html", "download/parvoz-employees.apk",
]


def rendered_site_conf() -> str:
    text = SCRIPT.read_text(encoding="utf-8")
    m = re.search(r"^site_template\(\) \{[^\n]*\n  cat <<'NGX'\n(.*?)\nNGX\n", text, re.S | re.M)
    if m is None:
        raise AssertionError("restore-server.sh: site_template heredoc topilmadi")
    return m.group(1).replace("@DOMAIN@", DOMAIN).replace("@BASE@", BASE) + "\n"


class RestoreNginxTemplateTest(unittest.TestCase):
    def setUp(self):
        self.conf = rendered_site_conf()
        site = ns.site_paths_from_dir(REPO / "website" / "public")
        self.site = sorted(set(site) | set(ns.site_paths_from_files(STAGED_EXTRA)))

    def test_first_landing_deploy_leaves_config_unchanged(self):
        out, report = ns.switch_config(self.conf, DOMAIN, ROOT, self.site)
        self.assertFalse(report.changed)
        self.assertEqual(out, self.conf)
        self.assertEqual(report.servers_switched, 1)
        self.assertEqual(report.rewritten, [])

    def test_service_and_short_link_locations_present(self):
        for loc in ("location /api {", "location /socket.io/ {", "location /storage/ {",
                    "location /kirolmaysan {", "location /app/ {", "location /child/ {",
                    "location = /ota-ona {", "location = /parent ", "location = /bola ",
                    "location = /growth ", "location = /privacy.html {",
                    "location = /account-deletion.html {"):
            self.assertIn(loc, self.conf)

    def test_flutter_aliases_point_to_ci_upload_dirs(self):
        self.assertIn(f"alias {BASE}/flutter/parent/;", self.conf)
        self.assertIn(f"alias {BASE}/flutter/child/;", self.conf)

    def test_https_block_works_before_letsencrypt(self):
        self.assertIn("ssl_certificate /etc/nginx/parvoz-tls/fullchain.pem;", self.conf)
        self.assertNotIn("/etc/letsencrypt/", self.conf)  # certbot'siz ham nginx -t o'tsin


if __name__ == "__main__":
    unittest.main()
