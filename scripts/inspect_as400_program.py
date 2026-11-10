#!/usr/bin/env python3
"""
AS/400 Blueprint X-Ray Inspector (DSPF + RPG + CL + DB Mapping)
Usage:
    python3 scripts/inspect_as400_program.py ARM110
    python3 scripts/inspect_as400_program.py CRM230

Automatically parses:
1. All active Record Formats (A          R ...) in the DSPF (*S.src), ignoring commented (A*) lines.
2. Every active Input (B/I) and Output (O) field, length, decimals, row/col coordinates, and screen labels.
3. All Function Keys (CA01..CF24) and Lookup Subfiles (SFL*).
4. All F-Spec database tables (Input vs Update/Add) in the RPG (*.src).
5. All BIKCDE lookup category codes (KCID / CIDCDE = 'XX'), MSG# error codes, and EXFMT screen flows.
6. Field-to-Column mappings (MOVE / MOVEL / Z-ADD between screen fields and DB columns).
"""
import glob
import os
import re
import sys
from collections import defaultdict

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AS400_SRC_DIR = os.path.join(BASE_DIR, "as400", "iszlib_source")


def find_source_files(prog_name: str):
    prog = prog_name.upper().rstrip("C")
    matches = glob.glob(os.path.join(AS400_SRC_DIR, "*_members", f"{prog}*.src"))
    files = {"rpg": None, "dspf": None, "cl": None, "other": []}
    for path in sorted(matches):
        fname = os.path.basename(path).upper()
        if fname == f"{prog}.SRC":
            files["rpg"] = path
        elif fname == f"{prog}S.SRC":
            files["dspf"] = path
        elif fname == f"{prog}C.SRC":
            files["cl"] = path
        else:
            files["other"].append(path)
    return files


def parse_dspf(dspf_path: str):
    with open(dspf_path, "r", encoding="utf-8", errors="replace") as f:
        lines = f.readlines()

    formats = []
    current_fmt = None
    fkeys = set()

    for raw_line in lines:
        line = raw_line.rstrip("\r\n")
        if len(line) < 7:
            continue
        # Column 6 is 'A' for DDS, Column 7 is '*' for comments
        if line[5] == "A" and line[6] == "*":
            continue
        if line[5] != "A":
            continue

        content = line[6:]
        # Check Function Keys CAxx / CFxx
        fk_match = re.search(r"\bC[AF](\d{2})\((?:\d{2}\s+)?'([^']*)'\)", content)
        if not fk_match:
            fk_match = re.search(r"\bC[AF](\d{2})\b", content)
        if fk_match:
            fkeys.add(f"F{int(fk_match.group(1))}")

        # Record format: A          R FMTNAME
        rec_match = re.match(r"^\s*R\s+([A-Z0-9#@$]+)", content)
        if rec_match:
            current_fmt = {
                "name": rec_match.group(1),
                "is_sfl": "SFL" in content,
                "fields": [],
                "labels": [],
            }
            formats.append(current_fmt)
            continue

        if current_fmt is None:
            continue

        if re.search(r"\bSFL\b", content):
            current_fmt["is_sfl"] = True

        # Parse named field: columns 19-28 (in 1-based DDS) -> content[12:22]
        # Standard DDS:
        # col 19-28: Name (content[12:22])
        # col 30-34: Length (content[23:28])
        # col 35: Data Type (content[28:29])
        # col 36-37: Decimal positions (content[29:31])
        # col 38: Usage B/I/O/H (content[31:32])
        # col 39-41: Line (content[32:35])
        # col 42-44: Pos (content[35:38])
        if len(content) >= 38:
            name = content[12:22].strip()
            length = content[23:28].strip()
            dtype = content[28:29].strip()
            dec = content[29:31].strip()
            usage = content[31:32].strip()
            row_str = content[32:35].strip()
            col_str = content[35:38].strip()
            rest = content[38:].strip()

            if name and (length or usage in ("B", "I", "O", "H")):
                current_fmt["fields"].append({
                    "name": name,
                    "length": length,
                    "dtype": dtype,
                    "dec": dec,
                    "usage": usage or "O",
                    "row": int(row_str) if row_str.isdigit() else 0,
                    "col": int(col_str) if col_str.isdigit() else 0,
                    "keywords": rest,
                })
            elif not name and row_str.isdigit() and col_str.isdigit():
                # Constant text label on screen
                txt_match = re.search(r"'([^']+)'", rest)
                if txt_match:
                    current_fmt["labels"].append({
                        "row": int(row_str),
                        "col": int(col_str),
                        "text": txt_match.group(1).strip(),
                    })

    return formats, sorted(fkeys, key=lambda x: int(x[1:]))


def parse_rpg(rpg_path: str):
    with open(rpg_path, "r", encoding="utf-8", errors="replace") as f:
        lines = f.readlines()

    tables = []
    exfmts = []
    subroutines = []
    bikcde_cids = set()
    msg_codes = set()
    field_mappings = defaultdict(set)
    last_kcid_literal = None

    for raw_line in lines:
        line = raw_line.rstrip("\r\n")
        if len(line) < 7:
            continue
        spec = line[5].upper()
        comment = line[6]
        if comment == "*":
            continue

        # F-Spec: File definitions
        if spec == "F":
            f_content = line[6:]
            t_match = re.match(r"^\s*([A-Z0-9]+)\s+([IUF]+)", f_content)
            if t_match:
                tables.append((t_match.group(1), t_match.group(2)))

        # C-Spec: Calculations
        elif spec == "C":
            c_content = line[6:]
            # Subroutine BEGSR
            sr_match = re.search(r"^\s*([A-Z0-9#@$]+)\s+BEGSR", c_content)
            if sr_match:
                subroutines.append(sr_match.group(1))

            # EXFMT
            ex_match = re.search(r"\bEXFMT\s+([A-Z0-9#@$]+)", c_content)
            if ex_match and ex_match.group(1) not in exfmts:
                exfmts.append(ex_match.group(1))

            # BIKCDE category code: MOVE/MOVEL 'XX' KCID or CIDCDE
            cid_match = re.search(r"MOVE[L]?\s+'([A-Z0-9]{2})'\s+(?:KCID|CIDCDE|WK#CID)", c_content)
            if cid_match:
                bikcde_cids.add(cid_match.group(1))

            # MSG# error codes
            msg_match = re.search(r"MOVE[L]?\s+'(\d{4})'\s+MSG#", c_content)
            if msg_match:
                msg_codes.add(msg_match.group(1))

            # MOVE / MOVEL / Z-ADD mapping between screen field (# or @) and DB field
            mv_match = re.search(
                r"\b(?:MOVE|MOVEL|Z-ADD)\s+([A-Z0-9#@$]+)\s+([A-Z0-9#@$]+)",
                c_content,
            )
            if mv_match:
                src, dst = mv_match.group(1), mv_match.group(2)
                if ("#" in src or "@" in src) and not ("#" in dst or "@" in dst):
                    field_mappings[src].add(f"-> {dst}")
                elif ("#" in dst or "@" in dst) and not ("#" in src or "@" in src):
                    field_mappings[dst].add(f"<- {src}")

    return {
        "tables": tables,
        "exfmts": exfmts,
        "subroutines": subroutines,
        "bikcde_cids": sorted(bikcde_cids),
        "msg_codes": sorted(msg_codes),
        "field_mappings": field_mappings,
    }


def main():
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/inspect_as400_program.py <PROGRAM_NAME>")
        sys.exit(1)

    prog = sys.argv[1].upper()
    files = find_source_files(prog)
    print(f"================================================================================")
    print(f"🔍 AS/400 BLUEPRINT X-RAY REPORT FOR: {prog}")
    print(f"================================================================================")
    print(f"  RPG Source : {files['rpg'] or 'NOT FOUND'}")
    print(f"  DSPF Source: {files['dspf'] or 'NOT FOUND'}")
    print(f"  CL Source  : {files['cl'] or 'NOT FOUND'}")
    if files["other"]:
        print(f"  Other Files: {', '.join(os.path.basename(p) for p in files['other'])}")
    print()

    rpg_info = {"field_mappings": {}}
    if files["rpg"]:
        rpg_info = parse_rpg(files["rpg"])
        print("📂 1. DATABASE TABLES & FILES (F-SPEC):")
        for tbl, mode in rpg_info["tables"]:
            role = "UPDATE/WRITE (U)" if "U" in mode or "O" in mode else "READ-ONLY (I)"
            print(f"   - {tbl:<12} : {role}")
        print()
        print(f"🔄 2. SCREEN FLOW (EXFMT ORDER): {' -> '.join(rpg_info['exfmts'])}")
        print(f"🗂️  3. BIKCDE LOOKUP CATEGORIES : {', '.join(rpg_info['bikcde_cids']) or 'None'}")
        print(f"⚠️  4. VALIDATION MSG# CODES    : {', '.join(rpg_info['msg_codes']) or 'None'}")
        print(f"⚙️  5. SUBROUTINES              : {', '.join(rpg_info['subroutines'])}")
        print()

    if files["dspf"]:
        formats, fkeys = parse_dspf(files["dspf"])
        print(f"⌨️  6. ACTIVE FUNCTION KEYS     : {', '.join(fkeys)}")
        print()
        print("🖥️  7. DSPF RECORD FORMATS & ACTIVE FIELDS (EXCLUDING A* COMMENTS):")
        for fmt in formats:
            active_fields = [f for f in fmt["fields"] if f["usage"] in ("B", "I", "O")]
            if not active_fields and not fmt["labels"]:
                continue
            sfl_tag = " [SUBFILE]" if fmt["is_sfl"] else ""
            print(f"\n  ┌── Record Format: {fmt['name']}{sfl_tag} ({len(active_fields)} fields) ──")
            for fld in active_fields:
                # Find nearest label on the same row to the left
                same_row_labels = [
                    lb["text"]
                    for lb in fmt["labels"]
                    if lb["row"] == fld["row"] and lb["col"] < fld["col"]
                ]
                nearest_label = same_row_labels[-1] if same_row_labels else ""
                maps = ", ".join(sorted(rpg_info["field_mappings"].get(fld["name"], [])))
                dec_str = f",{fld['dec']}" if fld["dec"] else ""
                len_type = f"{fld['length']}{fld['dtype']}{dec_str}"
                usage_badge = (
                    "INPUT/BOTH (B)"
                    if fld["usage"] in ("B", "I")
                    else "DISPLAY (O)   "
                )
                print(
                    f"  │  Row {fld['row']:02d} Col {fld['col']:02d} | {fld['name']:<10} | {usage_badge} | Len: {len_type:<6} | Label: {nearest_label:<22} | RPG Map: {maps}"
                )
            print("  └──────────────────────────────────────────────────────────────────────────")


if __name__ == "__main__":
    main()

