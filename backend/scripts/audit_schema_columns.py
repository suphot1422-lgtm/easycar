import os
import sys
import json
import re
from pathlib import Path

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

SEED_DIR = Path(__file__).parent.parent / "app" / "seed_data"

def get_schema_cols(table):
    sf = SEED_DIR / f"{table}.schema.json"
    if not sf.exists():
        sf = SEED_DIR / f"{table.lower()}.schema.json"
    if not sf.exists():
        return set()
    with open(sf, encoding="utf-8") as f:
        data = json.load(f)
    return {c["column_name"] for c in data}

# Let's inspect BIKOM1 columns
om1_cols = get_schema_cols("BIKOM1")
print("BIKOM1 has", len(om1_cols), "columns")
print("Is NATOM1 in BIKOM1?", "NATOM1" in om1_cols)
print("Is QO1OM1 in BIKOM1?", "QO1OM1" in om1_cols)
print("Is UP1OM1 in BIKOM1?", "UP1OM1" in om1_cols)

# Find all columns starting with Q or U or N in BIKOM1
print("Amount/Qty cols in BIKOM1:", [c for c in om1_cols if any(c.startswith(p) for p in ["Q", "U", "N", "A", "T", "B"])])

# Let's inspect BIKOM3 columns (used in purchasing.py and AP PO outstanding)
om3_cols = get_schema_cols("BIKOM3")
print("\nBIKOM3 has", len(om3_cols), "columns")

# Let's inspect BIKAM6 columns (used in kb.py)
am6_cols = get_schema_cols("BIKAM6")
print("BIKAM6 has", len(am6_cols), "columns")
