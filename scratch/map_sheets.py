import sys
import json
import re

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\menu_app_cl_dump.json', 'r', encoding='utf-8') as f:
    sheets = json.load(f)

# Let's inspect how the sheets work.
# In Menu-App (CL).xlsx, each sheet might be a snapshot of the menu tree when navigating through the menus.
# Let's see all unique sheets and what they expand.

# Let's print the structure of each sheet: which top level system is present, and what sub-rows are in it.
sheet_summary = {}

for sheet_name, rows in sheets.items():
    current_system = None
    current_category = None
    current_subcategory = None
    
    structure = []
    
    for r in rows:
        # Get column index with content
        items = [(i, val) for i, val in enumerate(r) if val.strip()]
        if not items:
            continue
        
        col, val = items[0]
        # Check col index
        # Let's collect lines with their column index
        structure.append((col, val))
        
    sheet_summary[sheet_name] = structure

# Let's see what sheet covers what system
print("Mapping sheets to expanded systems:")
for sheet_name, structure in sheet_summary.items():
    # Find the deepest column in this sheet
    max_col = max(col for col, val in structure)
    # Find which system has sub-items
    sys_expanded = []
    for idx, (col, val) in enumerate(structure):
        if col == 1:
            # Check if next rows have col > 1
            if idx + 1 < len(structure) and structure[idx+1][0] > 1:
                sys_expanded.append(val)
    print(f"{sheet_name}: Expanded -> {sys_expanded} (max_depth={max_col}, total_items={len(structure)})")

