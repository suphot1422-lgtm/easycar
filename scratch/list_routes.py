import sys
import os
import json

sys.stdout.reconfigure(encoding='utf-8')

# List all page files in frontend/app/(dashboard)
dashboard_root = r'c:\opSoft\frontend\app\(dashboard)'
routes = []

for root, dirs, files in os.walk(dashboard_root):
    for f in files:
        if f.endswith('.tsx') or f.endswith('.ts'):
            rel = os.path.relpath(os.path.join(root, f), dashboard_root)
            routes.append(rel)

print(f"Total frontend dashboard files: {len(routes)}")
for r in sorted(routes):
    print("  ", r)

# List backend routers
backend_routers_dir = r'c:\opSoft\backend\app\routers'
if os.path.exists(backend_routers_dir):
    backend_routers = os.listdir(backend_routers_dir)
    print(f"\nBackend routers: {len(backend_routers)}")
    for br in sorted(backend_routers):
        print("  ", br)
