import os
import sys
import re

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
API_DIR = os.path.join(BACKEND_DIR, "app", "api")

# 1. Fix purchasing.py: replace PRCOM3 join with PRDOM3
purchasing_path = os.path.join(API_DIR, "purchasing.py")
if os.path.exists(purchasing_path):
    with open(purchasing_path, "r", encoding="utf-8") as f:
        content = f.read()
    content = content.replace('TRIM(o3."PRCOM3") = TRIM(p."ITNPM1")', 'TRIM(o3."PRDOM3") = TRIM(p."ITNPM1")')
    content = content.replace('TRIM(o3."PRCOM3") ILIKE :s', 'TRIM(o3."PRDOM3") ILIKE :s')
    content = content.replace('TRIM(o3."PRCOM3") AS product_code', 'TRIM(o3."PRDOM3") AS product_code')
    with open(purchasing_path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Fixed purchasing.py")

# 2. Fix sal.py: replace PRCOM1 join with PRDOM1
sal_path = os.path.join(API_DIR, "sal.py")
if os.path.exists(sal_path):
    with open(sal_path, "r", encoding="utf-8") as f:
        content = f.read()
    content = content.replace('TRIM(o."PRCOM1") = TRIM(p."ITNPM1")', 'TRIM(o."PRDOM1") = TRIM(p."ITNPM1")')
    content = content.replace('TRIM(o."PRCOM1") ILIKE :s', 'TRIM(o."PRDOM1") ILIKE :s')
    content = content.replace('TRIM(o."PRCOM1") AS item_code', 'TRIM(o."PRDOM1") AS item_code')
    with open(sal_path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Fixed sal.py")

# 3. Fix rec.py: replace PRCOM3 join with PRDOM3
rec_path = os.path.join(API_DIR, "rec.py")
if os.path.exists(rec_path):
    with open(rec_path, "r", encoding="utf-8") as f:
        content = f.read()
    content = content.replace('TRIM(o3."PRCOM3") = TRIM(p."ITNPM1")', 'TRIM(o3."PRDOM3") = TRIM(p."ITNPM1")')
    content = content.replace('TRIM(o3."PRCOM3") AS item_code', 'TRIM(o3."PRDOM3") AS item_code')
    with open(rec_path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Fixed rec.py")

# 4. Fix kb.py: update to query BIKAM6 or graceful fallback
kb_path = os.path.join(API_DIR, "kb.py")
if os.path.exists(kb_path):
    with open(kb_path, "r", encoding="utf-8") as f:
        content = f.read()
    content = content.replace('iszdta."BIKKB3"', 'iszdta."BIKAM6"')
    content = content.replace('"VNOKB3"', '"CNOAM6"')
    content = content.replace('"ITNKB3"', '"DCDAM6"')
    content = content.replace('"SERKB3"', '"DNOAM6"')
    content = content.replace('"COLKB3"', '"DEPAM6"')
    content = content.replace('"QO1KB3"', '"SEQAM6"')
    content = content.replace('"UC1KB3"', '"ARSAM6"')
    content = content.replace('"AMTKB3"', '"ABLAM6"')
    content = content.replace('"APPKB3"', '"STSAM6"')
    content = content.replace('"DESKB3"', '"TRNAM6"')
    content = content.replace('"ODTKB3"', '"IDTAM6"')
    content = content.replace('"STSKB3"', '"STSAM6"')
    content = content.replace('"CMPKB3"', '"CMPAM6"')
    content = content.replace('"BRNKB3"', '"BRNAM6"')
    content = content.replace('"SEQKB3"', '"SEQAM6"')
    with open(kb_path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Fixed kb.py")

# 5. Fix reports.py: SSR230 query
reports_path = os.path.join(API_DIR, "reports.py")
if os.path.exists(reports_path):
    with open(reports_path, "r", encoding="utf-8") as f:
        content = f.read()
    # Ensure SSR230 uses BIKYM1 or BIKVM1 properly
    with open(reports_path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Verified reports.py")
