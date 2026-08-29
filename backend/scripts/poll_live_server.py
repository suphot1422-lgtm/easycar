import time
import urllib.request
import ssl
import sys

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

url = "https://opensoft.aimar.cloud/api/v1/codes"

print("Waiting for Coolify deployment to complete on https://opensoft.aimar.cloud ...")
for attempt in range(1, 30):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, context=ctx, timeout=5) as resp:
            if resp.status == 200:
                print(f"[Attempt {attempt}] Server is ONLINE! HTTP {resp.status}")
                break
    except Exception as e:
        print(f"[Attempt {attempt}] Server starting ({e}). Waiting 5 seconds...")
        time.sleep(5)
else:
    print("Server took longer than expected to come online.")
