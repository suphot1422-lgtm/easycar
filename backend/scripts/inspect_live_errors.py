import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

failed_urls = [
    "/api/v1/billing/orders",
    "/api/v1/purchasing/orders",
    "/api/v1/aut/users",
    "/api/v1/inv/stock",
    "/api/v1/kb/records",
    "/api/v1/monthly/audit",
    "/api/v1/sal/analysis",
]

for p in failed_urls:
    url = "https://opensoft.aimar.cloud" + p
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, context=ctx, timeout=10) as resp:
            print(f"{p}: 200 OK -> {resp.read().decode()[:80]}")
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="ignore")
        print(f"{p}: HTTP {e.code} -> {body}")
    except Exception as e:
        print(f"{p}: {e}")
