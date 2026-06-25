import urllib.request
import json

try:
    with urllib.request.urlopen("http://localhost:8000/health") as response:
        print("Health check response:", response.status)
        print(response.read().decode())
except Exception as e:
    print("Health check failed:", e)

try:
    with urllib.request.urlopen("http://localhost:8000/api/v1/setup1/ssm260/search") as response:
        print("Search API response:", response.status)
        print(response.read().decode())
except Exception as e:
    print("Search API failed:", e)
