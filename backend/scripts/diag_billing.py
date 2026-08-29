import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def test_url(url):
    print(f"Testing {url} ...")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, context=ctx, timeout=10) as resp:
            data = json.loads(resp.read().decode())
            print(f"  Status: {resp.status}")
            print(f"  Total: {data.get('total')}")
            print(f"  Items: {len(data.get('items', []))}")
            if data.get('items'):
                print(f"  Sample: {data['items'][0]}")
    except Exception as e:
        print(f"  Error: {e}")

print("=== LOCAL ===")
test_url("http://127.0.0.1:8000/api/v1/billing/orders")

print("\n=== LIVE CLOUD ===")
test_url("https://opensoft.aimar.cloud/api/v1/billing/orders")
