import os

pages = ["ssm111", "ssm170", "ssm180", "ssm200", "ssm210", "ssm220", "ssm230", "ssm250", "ssm260"]
base_dir = "c:/opSoft/frontend/app/(dashboard)/setup1"

for p in pages:
    path = os.path.join(base_dir, p, "page.tsx")
    if os.path.exists(path):
        size = os.path.getsize(path)
        print(f"File: {p}/page.tsx | Size: {size} bytes")
        with open(path, "r", encoding="utf-8") as f:
            lines = f.readlines()
            print(f"  Total lines: {len(lines)}")
            # Check for button labels
            buttons = [l.strip() for l in lines if "F1" in l or "F5" in l or "F12" in l or "keydown" in l]
            print(f"  Key refs: {buttons[:5]}")
    else:
        print(f"File: {p}/page.tsx | Does not exist!")
