import sys
sys.path.append("c:/opSoft/backend")
from app.main import app

print("Registered Routes:")
for route in app.routes:
    print(f"  Path: {route.path} -> Methods: {route.methods}")
