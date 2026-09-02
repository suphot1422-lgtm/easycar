import sys
import json
import re

sys.stdout.reconfigure(encoding='utf-8')

# Read menu-data.ts
with open(r'c:\opSoft\frontend\lib\menu-data.ts', 'r', encoding='utf-8') as f:
    content = f.read()

# Verify that there are 18 systems
systems = re.findall(r'number:\s*(\d+),\s*id:\s*"([^"]+)",\s*name:\s*"([^"]+)"', content)

print(f"Total systems detected in menu-data.ts: {len(systems)}")
for num, key, name in systems:
    print(f"  System {num:2s}: {name} ({key})")

assert len(systems) == 18, f"Expected 18 systems, found {len(systems)}"

# Verify forbidden systems are NOT present
for num, key, name in systems:
    assert "เงินเดือน" not in name, f"Forbidden system found: {name}"
    assert "บริการ" not in name, f"Forbidden system found: {name}"
    assert "payroll" not in key, f"Forbidden key found: {key}"
    assert "service" not in key, f"Forbidden key found: {key}"

# Count total items and categories
total_cats = len(re.findall(r'name:\s*"([^"]+)",\s*items:\s*\[', content))
total_items = len(re.findall(r'label:\s*"([^"]+)",\s*fullLabel:', content))

print(f"\nTotal Categories: {total_cats}")
print(f"Total Menu Items: {total_items}")

print("\nAll validation checks PASSED perfectly!")
