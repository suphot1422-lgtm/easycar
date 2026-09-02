import sys
import json
import os

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\menu_app_cl_dump.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

# Let's see what each sheet represents
# Look at Menu.01
print("=== MENU.01 ===")
for r in data.get('Menu.01', []):
    print(r)

# Let's identify the unique top-level systems across all sheets
# Usually in column 1 (index 1) or column 0
systems_set = []
for sheet_name, rows in data.items():
    for r in rows:
        # Find which column has text
        cols = [i for i, v in enumerate(r) if v.strip()]
        if cols:
            # Let's inspect rows
            pass

# Let's dump a structured summary of each sheet
summary = []
for sheet_name, rows in data.items():
    sheet_lines = [f"=== {sheet_name} ==="]
    for r in rows:
        non_empty = [(i, v) for i, v in enumerate(r) if v.strip()]
        if non_empty:
            line_str = " | ".join([f"[c{i}] {v}" for i, v in non_empty])
            sheet_lines.append("  " + line_str)
    summary.append("\n".join(sheet_lines))

with open(r'c:\opSoft\scratch\all_sheets_detailed.txt', 'w', encoding='utf-8') as f:
    f.write("\n\n".join(summary))

print(f"Saved all sheets detailed to c:\\opSoft\\scratch\\all_sheets_detailed.txt")
