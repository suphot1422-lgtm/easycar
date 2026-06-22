import requests

endpoints = [
    "/api/v1/setup1/ar-outstanding",
    "/api/v1/setup1/ar-payments",
    "/api/v1/setup1/ap-outstanding",
    "/api/v1/setup1/ap-payments",
    "/api/v1/setup1/input-tax-outstanding",
]

for ep in endpoints:
    url = f"http://localhost:8000{ep}?page=1&page_size=5"
    try:
        r = requests.get(url)
        print(f"GET {ep} -> Status: {r.status_code}")
        if r.status_code == 200:
            data = r.json()
            print(f"   Total: {data.get('total')}, Items count: {len(data.get('items', []))}")
            if data.get('items'):
                print(f"   First item: {data['items'][0]}")
        else:
            print(f"   Response: {r.text}")
    except Exception as e:
        print(f"GET {ep} failed: {e}")
