import os
import sys
import json
import re

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\full_menu_tree.json', 'r', encoding='utf-8') as f:
    full_tree = json.load(f)

src_root = r'c:\opSoft\as400\iszlib_source'

# Scan all files in iszlib_source
all_src_files = {}
for root, dirs, files in os.walk(src_root):
    for f in files:
        base, ext = os.path.splitext(f)
        all_src_files[base.upper()] = os.path.join(root, f)

print(f"Total AS/400 source files indexed: {len(all_src_files)}")

def extract_program_code(name):
    m = re.search(r'\(([^)]+)\)', name)
    if m:
        return m.group(1).strip()
    return ""

def analyze_source(code):
    if not code:
        return {"status": "NO_CODE"}
    
    clean_code = re.sub(r'[^a-zA-Z0-9]', '', code).upper()
    # Also strip trailing C (e.g. PUR110C -> PUR110)
    base_code = clean_code[:-1] if clean_code.endswith('C') and len(clean_code) > 4 else clean_code
    
    # Look for DSPF (S), PRTF (P), RPGLE, CLP
    dspf_key = f"{base_code}S"
    prtf_key = f"{base_code}P"
    rpg_key = base_code
    clp_key = f"{base_code}C"
    
    found_files = {}
    if clean_code in all_src_files:
        found_files["DIRECT"] = all_src_files[clean_code]
    if dspf_key in all_src_files:
        found_files["DSPF"] = all_src_files[dspf_key]
    if prtf_key in all_src_files:
        found_files["PRTF"] = all_src_files[prtf_key]
    if rpg_key in all_src_files:
        found_files["RPG"] = all_src_files[rpg_key]
    if clp_key in all_src_files:
        found_files["CLP"] = all_src_files[clp_key]
        
    # Also check variations like PUR110PT, PUR110PE
    for k, p in all_src_files.items():
        if k.startswith(base_code) and k not in found_files:
            found_files[k] = p
            
    # Parse tables referenced in RPG
    tables = []
    if "RPG" in found_files:
        with open(found_files["RPG"], 'r', encoding='latin-1', errors='ignore') as rf:
            for l in rf:
                if len(l) > 10 and l[5:6] == 'F' and not l[6:7] == '*':
                    tbl = l[6:16].strip()
                    if tbl and tbl not in tables:
                        tables.append(tbl)

    # Parse DSPF formats
    record_formats = []
    subfiles = []
    if "DSPF" in found_files:
        with open(found_files["DSPF"], 'r', encoding='latin-1', errors='ignore') as df:
            for l in df:
                if ' R ' in l:
                    fmt = l[len(l)-10:].strip() if len(l) > 15 else l.strip()
                    parts = l.strip().split()
                    if len(parts) >= 3 and parts[1] == 'R':
                        record_formats.append(parts[2])
                    if 'SFL' in l and not 'SFLCTL' in l:
                        subfiles.append(l.strip())

    return {
        "code": code,
        "clean_code": clean_code,
        "base_code": base_code,
        "files_count": len(found_files),
        "files": {k: os.path.relpath(v, src_root) for k, v in found_files.items()},
        "tables": tables[:6],
        "formats": record_formats[:6],
        "subfiles": subfiles[:3]
    }

system_blueprint_audit = {}

for sys_name, sys_data in full_tree.items():
    num = sys_data["number"]
    key = sys_data["key"]
    
    sys_audit = {
        "number": num,
        "name": sys_name,
        "key": key,
        "categories": {}
    }
    
    for cat_name, cat_data in sys_data["categories"].items():
        cat_items_audit = []
        for item in cat_data["items"]:
            raw_name = item["name"]
            code = extract_program_code(raw_name)
            analysis = analyze_source(code)
            cat_items_audit.append({
                "raw_name": raw_name,
                "label": re.sub(r'\s*\([^)]+\)', '', raw_name).strip(),
                "code": code,
                "subitems": item["subitems"],
                "analysis": analysis
            })
        sys_audit["categories"][cat_name] = cat_items_audit
        
    system_blueprint_audit[num] = sys_audit

with open(r'c:\opSoft\scratch\system_blueprint_audit.json', 'w', encoding='utf-8') as f:
    json.dump(system_blueprint_audit, f, ensure_ascii=False, indent=2)

print("Saved complete audit to c:\\opSoft\\scratch\\system_blueprint_audit.json")
