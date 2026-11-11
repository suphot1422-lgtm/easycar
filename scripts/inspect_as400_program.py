#!/usr/bin/env python3
"""
AS/400 Blueprint X-Ray & 5-Part 100% Full-Read Inspector (CL + DSPF + RPG KLIST + BEGSR Chunks)

Solves the <truncated> problem on 5,000-10,000 line RPG files by slicing a program into 5 structured parts:
  1) CL + DSPF active screens & fields:
     python3 scripts/inspect_as400_program.py <PROG> --dspf
  2) F-Spec + KLIST/KFLD + Complete Subroutine Table of Contents (1..N):
     python3 scripts/inspect_as400_program.py <PROG> --toc
  3) Read Subroutines by Functional Group (1..5):
     python3 scripts/inspect_as400_program.py <PROG> --group 1   # 1: MAIN & Screen Flow (MAIN, R001.., RTN001.., INIT*)
     python3 scripts/inspect_as400_program.py <PROG> --group 2   # 2: Validation & Error Checks (CHK*, EDIT*, VAL*)
     python3 scripts/inspect_as400_program.py <PROG> --group 3   # 3: Display, Calculation & Lookups (DSP*, SFL*, CAL*, SCH*)
     python3 scripts/inspect_as400_program.py <PROG> --group 4   # 4: Write, Update & Doc Numbering (UPD*, UP#*, ADD*, GEN*, WRT*, SAV*)
     python3 scripts/inspect_as400_program.py <PROG> --group 5   # 5: Cancel, Delete & Reverse (RTN*, RET*, CEL*, FLG*, *FLG, DEL*, CAN*)
  4) Read Subroutines by Index Range (e.g., 1-8, 9-16) to guarantee zero <truncated>:
     python3 scripts/inspect_as400_program.py <PROG> --range 1-8
  5) Read specific Subroutines by name (or RPG line range for huge subroutines):
     python3 scripts/inspect_as400_program.py <PROG> --sr MAIN,CHK01,UPDSF1
     python3 scripts/inspect_as400_program.py <PROG> --lines 3008-3800
"""
import argparse
import glob
import os
import re
import sys
from collections import defaultdict

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AS400_SRC_DIR = os.path.join(BASE_DIR, "as400", "iszlib_source")

GROUP_NAMES = {
    1: "Group 1 [FLOW]     : คุมการไหลของหน้าจอ (MAIN, R001-R011, RTN001-009, INIT*)",
    2: "Group 2 [VALIDATE] : ตรวจสอบเงื่อนไขและดัก Error (CHK*, EDIT*, VAL*)",
    3: "Group 3 [DSP/CALC] : ดึงข้อมูล แสดงผล คำนวณ และค้นหา F4 (DSP*, SFL*, CAL*, SCH*)",
    4: "Group 4 [SAVE/UPD] : บันทึก แก้ไข และรันเลขเอกสาร (UPD*, ADD*, GEN*, WRT*, SAV*)",
    5: "Group 5 [CANCEL]   : ยกเลิก ลบ และคืนค่า (RTN*, RET*, CEL*, FLG*, *FLG, DEL*)",
}


def classify_subroutine(sr_name: str) -> int:
    name = sr_name.upper().strip()
    # R001..R015 or RTN001..RTN015 are screen flow routines
    if name == "MAIN" or re.match(r"^(R0\d+|RTN0\d+|MAIN.*|INIT.*|@.*|SCR.*)$", name):
        return 1
    if re.match(r"^(CHK.*|EDIT.*|VAL.*|ERR.*)$", name):
        return 2
    if re.match(r"^(UPD.*|UP#.*|ADD.*|GEN.*|WRT.*|SAV.*|INS.*|MOV.*|RUN.*|NB.*)$", name):
        return 4
    if re.match(r"^(RTN.*|RET.*|CEL.*|FLG.*|.*FLG|DEL.*|CAN.*|REV.*|CLS.*)$", name):
        return 5
    return 3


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


def parse_cl(cl_path: str):
    with open(cl_path, "r", encoding="utf-8", errors="replace") as f:
        lines = f.readlines()
    active_lines = []
    for idx, raw_line in enumerate(lines, start=1):
        line = raw_line.rstrip("\r\n")
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("/*") and stripped.endswith("*/"):
            continue
        active_lines.append((idx, line))
    return active_lines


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
        if line[5] == "A" and line[6] == "*":
            continue
        if line[5] != "A":
            continue

        content = line[6:]
        fk_match = re.search(r"\bC[AF](\d{2})\((?:\d{2}\s+)?'([^']*)'\)", content)
        if not fk_match:
            fk_match = re.search(r"\bC[AF](\d{2})\b", content)
        if fk_match:
            fkeys.add(f"F{int(fk_match.group(1))}")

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
    klists = []
    current_klist = None
    bikcde_cids = set()
    msg_codes = set()
    field_mappings = defaultdict(set)

    sr_blocks = []
    main_c_lines = []
    all_active_lines = []
    first_begsr_seen = False
    current_sr = None

    for idx, raw_line in enumerate(lines, start=1):
        line = raw_line.rstrip("\r\n")
        if len(line) < 7:
            continue
        spec = line[5].upper()
        comment = line[6]
        if comment == "*":
            continue

        all_active_lines.append((idx, line[5:]))

        # F-Spec: File definitions
        if spec == "F":
            f_content = line[6:]
            t_match = re.match(r"^\s*([A-Z0-9]+)\s+([IUF]+)", f_content)
            if t_match:
                tables.append((t_match.group(1), t_match.group(2), idx, line[5:]))

        # C-Spec: Calculations
        elif spec == "C":
            c_content = line[6:]

            # Check KLIST / KFLD
            kl_match = re.search(r"^\s*([A-Z0-9#@$]+)\s+KLIST\b", c_content)
            if kl_match:
                current_klist = {"name": kl_match.group(1), "line": idx, "kflds": []}
                klists.append(current_klist)
            else:
                kf_match = re.search(r"\bKFLD\s+([A-Z0-9#@$]+)", c_content)
                if kf_match and current_klist is not None:
                    current_klist["kflds"].append(kf_match.group(1))
                elif re.search(
                    r"\b(CHAIN|SETLL|READE|BEGSR|EXSR|MOVEL|MOVE|Z-ADD)\b", c_content
                ):
                    current_klist = None

            # Subroutine BEGSR / ENDSR tracking
            begsr_match = re.search(r"^\s*([A-Z0-9#@$]+)\s+BEGSR\b", c_content)
            endsr_match = re.search(r"\bENDSR\b", c_content)

            if begsr_match:
                first_begsr_seen = True
                sr_name = begsr_match.group(1)
                current_sr = {
                    "name": sr_name,
                    "start_line": idx,
                    "end_line": idx,
                    "group": classify_subroutine(sr_name),
                    "lines": [(idx, line[5:])],
                }
                sr_blocks.append(current_sr)
            elif current_sr is not None:
                current_sr["lines"].append((idx, line[5:]))
                current_sr["end_line"] = idx
                if endsr_match:
                    current_sr = None
            elif not first_begsr_seen:
                main_c_lines.append((idx, line[5:]))

            # EXFMT
            ex_match = re.search(r"\bEXFMT\s+([A-Z0-9#@$]+)", c_content)
            if ex_match and ex_match.group(1) not in exfmts:
                exfmts.append(ex_match.group(1))

            # BIKCDE category code: MOVE/MOVEL 'XX' KCID or CIDCDE
            cid_match = re.search(
                r"MOVE[L]?\s+'([A-Z0-9]{2})'\s+(?:KCID|CIDCDE|WK#CID)", c_content
            )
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
                    field_mappings[src].add(f"->{dst}")
                elif ("#" in dst or "@" in dst) and not ("#" in src or "@" in src):
                    field_mappings[dst].add(f"<-{src}")

    all_blocks = []
    if main_c_lines:
        all_blocks.append({
            "name": "MAIN",
            "start_line": main_c_lines[0][0],
            "end_line": main_c_lines[-1][0],
            "group": 1,
            "lines": main_c_lines,
        })
    all_blocks.extend(sr_blocks)

    for i, blk in enumerate(all_blocks, start=1):
        blk["index"] = i

    return {
        "total_lines": len(lines),
        "all_active_lines": all_active_lines,
        "tables": tables,
        "klists": klists,
        "exfmts": exfmts,
        "sr_blocks": all_blocks,
        "bikcde_cids": sorted(bikcde_cids),
        "msg_codes": sorted(msg_codes),
        "field_mappings": field_mappings,
    }


def summarize_sr_ops(lines):
    tables_touched = set()
    msgs = set()
    for _, text in lines:
        c = text[1:] if len(text) > 1 else text
        for op in ("EXFMT", "WRITE", "UPDAT", "DELET"):
            m = re.search(rf"\b{op}\s+([A-Z0-9#@$]+)", c)
            if m:
                tables_touched.add(f"{op}:{m.group(1)}")
        mm = re.search(r"MOVE[L]?\s+'(\d{4})'\s+MSG#", c)
        if mm:
            msgs.add(f"M:{mm.group(1)}")
    summary_parts = sorted(tables_touched)[:4] + sorted(msgs)[:4]
    return ",".join(summary_parts)


def chunk_sr_blocks(blocks, max_lines: int = 220):
    """Split subroutine blocks (or large individual subroutines) into <= max_lines chunks to prevent <truncated>."""
    chunks = []
    curr_items = []
    curr_lines = 0

    for blk in blocks:
        blk_len = len(blk["lines"])
        if blk_len > max_lines:
            if curr_items:
                chunks.append(curr_items)
                curr_items = []
                curr_lines = 0
            total_parts = (blk_len + max_lines - 1) // max_lines
            for p_idx in range(total_parts):
                sub_lines = blk["lines"][p_idx * max_lines : (p_idx + 1) * max_lines]
                chunks.append([{
                    "index": blk["index"],
                    "name": f"{blk['name']} [Part {p_idx + 1}/{total_parts}]",
                    "start_line": sub_lines[0][0],
                    "end_line": sub_lines[-1][0],
                    "group": blk["group"],
                    "lines": sub_lines,
                }])
        else:
            if curr_items and curr_lines + blk_len > max_lines:
                chunks.append(curr_items)
                curr_items = []
                curr_lines = 0
            curr_items.append(blk)
            curr_lines += blk_len

    if curr_items:
        chunks.append(curr_items)
    return chunks


def print_sr_blocks(blocks, prog: str, chunk_num: int = 0, max_lines: int = 220):
    if not blocks:
        print("No matching subroutines found.")
        return
    chunks = chunk_sr_blocks(blocks, max_lines=max_lines)
    total_chunks = len(chunks)

    if total_chunks > 1 and chunk_num == 0:
        # Default to Chunk 1 when output would exceed max_lines so <truncated> NEVER happens!
        chunk_num = 1
        print(
            f"⚡ AUTO-SLICED INTO {total_chunks} CHUNKS (<= {max_lines} active lines each) TO PREVENT <truncated>!"
        )
        print(f"   Showing Chunk 1/{total_chunks}. Read remaining chunks with: --chunk 2 .. --chunk {total_chunks}")
        print()

    if chunk_num > 0:
        if chunk_num < 1 or chunk_num > total_chunks:
            print(f"Invalid --chunk {chunk_num}. Valid chunks: 1..{total_chunks}")
            return
        selected = chunks[chunk_num - 1]
        if total_chunks > 1:
            print(f"📦 CHUNK {chunk_num}/{total_chunks}:")
    else:
        selected = blocks

    for blk in selected:
        print("=" * 80)
        print(
            f"📌 [{prog}] SR #{blk['index']:02d}: {blk['name']} "
            f"(L{blk['start_line']}..{blk['end_line']} | {len(blk['lines'])} lines | Grp {blk['group']})"
        )
        print("=" * 80)
        for line_no, code in blk["lines"]:
            print(f"{line_no:5d}: {code}")
        print()

    if total_chunks > 1 and 0 < chunk_num < total_chunks:
        print(f"👉 NEXT CHUNK: add --chunk {chunk_num + 1} (of {total_chunks})")


def print_toc_section(prog: str, files: dict, rpg_info: dict, max_lines: int = 220):
    print("=" * 80)
    print(f"🔍 AS/400 5-PART BLUEPRINT TOC FOR: {prog} (RPG: {rpg_info['total_lines']} lines)")
    print("=" * 80)

    if files["cl"]:
        cl_lines = parse_cl(files["cl"])
        print(f"📜 PART 1. CL PROGRAM COMMANDS — PARM / OVRDBF / CALL ({len(cl_lines)} lines):")
        for lno, ltxt in cl_lines:
            print(f"  {lno:4d}: {ltxt}")
        print()
    else:
        print("📜 PART 1. CL PROGRAM: (No *C.src found)\n")

    if files["dspf"]:
        formats, fkeys = parse_dspf(files["dspf"])
        print(f"🖥️  PART 2. DSPF SCREENS & SUBFILES OVERVIEW ({len(formats)} Record Formats):")
        print(f"  ⌨️  Active F-Keys: {', '.join(fkeys) if fkeys else 'None'}")
        sfl_names = []
        for fmt in formats:
            in_flds = [f["name"] for f in fmt["fields"] if f["usage"] in ("B", "I")]
            out_flds = [f["name"] for f in fmt["fields"] if f["usage"] == "O"]
            fname = fmt["name"]
            if fmt["is_sfl"] or fname.startswith(("SFL", "CTL", "CLR", "HLP", "MSG")):
                sfl_names.append(fname)
                continue
            if not in_flds and not out_flds:
                continue
            in_preview = ", ".join(in_flds[:8]) + ("..." if len(in_flds) > 8 else "")
            print(
                f"  • {fname:<10} [SCR] : {len(in_flds):2d} Input ({in_preview or '-'}) | {len(out_flds):2d} Output"
            )
        if sfl_names:
            print(f"  • Subfiles/Lookups ({len(sfl_names)}): {', '.join(sfl_names)}")
        print(f"  (Run `python3 scripts/inspect_as400_program.py {prog} --dspf` for 100% field coordinates & RPG maps)\n")
    else:
        print("🖥️  PART 2. DSPF SCREENS: (No *S.src found)\n")

    if files["rpg"]:
        print("📂 PART 3. DATABASE TABLES (F-SPEC):")
        for tbl, mode, lno, _ in rpg_info["tables"]:
            role = "UPDATE/WRITE (U)" if "U" in mode or "O" in mode else "READ-ONLY (I)"
            print(f"  L{lno:<4d} {tbl:<10} : {role}")
        print()

        print(f"🔑 PART 4. ALL KLIST & KFLD ({len(rpg_info['klists'])} KLISTs):")
        for kl in rpg_info["klists"]:
            kfld_str = " + ".join(kl["kflds"]) if kl["kflds"] else "(no KFLD)"
            print(f"  L{kl['line']:<4d} {kl['name']:<8} => {kfld_str}")
        print()

        print(f"🔄 EXFMT FLOW : {' -> '.join(rpg_info['exfmts'])}")
        print(f"🗂️  BIKCDE CID : {', '.join(rpg_info['bikcde_cids']) or 'None'}")
        print(f"⚠️  MSG# CODES : {', '.join(rpg_info['msg_codes']) or 'None'}")
        print()

        total_sr = len(rpg_info["sr_blocks"])
        print(f"📑 PART 5. SUBROUTINE TOC (1..{total_sr} of {total_sr} Subroutines):")
        for grp_id in range(1, 6):
            grp_blocks = [b for b in rpg_info["sr_blocks"] if b["group"] == grp_id]
            grp_chunks = chunk_sr_blocks(grp_blocks, max_lines=max_lines)
            grp_lines = sum(len(b["lines"]) for b in grp_blocks)
            chunk_hint = (
                f" -> {len(grp_chunks)} chunks (--chunk 1..{len(grp_chunks)})"
                if len(grp_chunks) > 1
                else " -> 1 chunk"
            )
            print(f"\n  [{GROUP_NAMES[grp_id]}] ({len(grp_blocks)} SRs, {grp_lines} active lines{chunk_hint})")
            for b in grp_blocks:
                ops_info = summarize_sr_ops(b["lines"])
                ops_suffix = f" | {ops_info}" if ops_info else ""
                print(
                    f"   #{b['index']:02d} {b['name']:<8} L{b['start_line']:4d}-{b['end_line']:4d} ({len(b['lines']):3d}L){ops_suffix}"
                )
        print()
        print("💡 COMMANDS TO READ 100% WITHOUT <truncated>:")
        print(f"  • DSPF Full Field Map   : python3 scripts/inspect_as400_program.py {prog} --dspf")
        print(f"  • Read by Group (1..5)  : python3 scripts/inspect_as400_program.py {prog} --group 1 [--chunk 1]")
        print(f"  • Read Specific SRs     : python3 scripts/inspect_as400_program.py {prog} --sr MAIN,CHK01")
        print(f"  • Read by Index Range   : python3 scripts/inspect_as400_program.py {prog} --range 1-8")
        print(f"  • Read RPG Line Range   : python3 scripts/inspect_as400_program.py {prog} --lines 1-450")
        print()


def print_dspf_section(prog: str, files: dict, rpg_info: dict):
    if not files["dspf"]:
        print(f"No DSPF found for {prog}")
        return
    formats, fkeys = parse_dspf(files["dspf"])
    print("=" * 80)
    print(f"🖥️  PART 1B. DSPF RECORD FORMATS & FIELDS FOR: {prog}")
    print(f"⌨️  ACTIVE FUNCTION KEYS: {', '.join(fkeys)}")
    print("=" * 80)
    for fmt in formats:
        active_fields = [f for f in fmt["fields"] if f["usage"] in ("B", "I", "O")]
        if not active_fields and not fmt["labels"]:
            continue
        sfl_tag = " [SUBFILE]" if fmt["is_sfl"] else ""
        print(f"\n┌── Format: {fmt['name']}{sfl_tag} ({len(active_fields)} fields) ──")
        for fld in active_fields:
            same_row_labels = [
                lb["text"]
                for lb in fmt["labels"]
                if lb["row"] == fld["row"] and lb["col"] < fld["col"]
            ]
            nearest_label = same_row_labels[-1] if same_row_labels else ""
            maps = ",".join(sorted(rpg_info["field_mappings"].get(fld["name"], [])))
            dec_str = f",{fld['dec']}" if fld["dec"] else ""
            len_type = f"{fld['length']}{fld['dtype']}{dec_str}"
            usage_badge = "B" if fld["usage"] in ("B", "I") else "O"
            print(
                f"│ R{fld['row']:02d}C{fld['col']:02d} | {fld['name']:<8} | {usage_badge} | {len_type:<5} | {nearest_label:<20} | {maps}"
            )
        print("└" + "─" * 72)


def main():
    parser = argparse.ArgumentParser(
        description="AS/400 Blueprint X-Ray & 5-Part 100% Full-Read Inspector"
    )
    parser.add_argument("program", help="Program code, e.g. ARM110, CRM230, APM110")
    parser.add_argument(
        "--toc",
        action="store_true",
        help="Show 5-Part Table of Contents (CL, F-Spec, KLIST/KFLD, and numbered BEGSR TOC)",
    )
    parser.add_argument(
        "--dspf",
        action="store_true",
        help="Show DSPF Record Formats, Function Keys, and Active Fields with RPG mappings",
    )
    parser.add_argument(
        "--sr",
        type=str,
        help="Comma-separated subroutine names to print in full (e.g. MAIN,CHK01,UPDSF1)",
    )
    parser.add_argument(
        "--group",
        type=str,
        help="Print all subroutines in functional group 1, 2, 3, 4, 5, or 'all'",
    )
    parser.add_argument(
        "--range",
        type=str,
        help="Print subroutines by 1-based index range, e.g. 1-8 or 9-16",
    )
    parser.add_argument(
        "--lines",
        type=str,
        help="Print active non-comment RPG lines in line range, e.g. 3008-3800",
    )
    parser.add_argument(
        "--chunk",
        type=int,
        default=0,
        help="1-based chunk number when --group / --sr / --range exceeds max-lines (prevents <truncated>)",
    )
    parser.add_argument(
        "--max-lines",
        type=int,
        default=220,
        help="Maximum active lines per chunk (default: 220)",
    )

    args = parser.parse_args()
    prog = args.program.upper()
    files = find_source_files(prog)

    rpg_info = (
        parse_rpg(files["rpg"])
        if files["rpg"]
        else {
            "total_lines": 0,
            "all_active_lines": [],
            "tables": [],
            "klists": [],
            "exfmts": [],
            "sr_blocks": [],
            "bikcde_cids": [],
            "msg_codes": [],
            "field_mappings": {},
        }
    )

    if args.lines:
        m = re.match(r"^(\d+)-(\d+)$", args.lines.strip())
        if not m:
            print("Invalid --lines format. Use e.g. --lines 3008-3800")
            sys.exit(1)
        start_ln, end_ln = int(m.group(1)), int(m.group(2))
        print(f"📌 [{prog}] ACTIVE RPG LINES {start_ln}..{end_ln}:")
        print("=" * 80)
        for line_no, code in rpg_info["all_active_lines"]:
            if start_ln <= line_no <= end_ln:
                print(f"{line_no:5d}: {code}")
        return

    if args.sr:
        wanted = [s.strip().upper() for s in args.sr.split(",") if s.strip()]
        blocks = [b for b in rpg_info["sr_blocks"] if b["name"].upper() in wanted]
        print_sr_blocks(blocks, prog, chunk_num=args.chunk, max_lines=args.max_lines)
        return

    if args.group:
        if args.group.lower() == "all":
            print_sr_blocks(rpg_info["sr_blocks"], prog, chunk_num=args.chunk, max_lines=args.max_lines)
            return
        grp_id = int(args.group)
        print(f"🔍 {GROUP_NAMES.get(grp_id, f'Group {grp_id}')}")
        blocks = [b for b in rpg_info["sr_blocks"] if b["group"] == grp_id]
        print_sr_blocks(blocks, prog, chunk_num=args.chunk, max_lines=args.max_lines)
        return

    if args.range:
        m = re.match(r"^(\d+)-(\d+)$", args.range.strip())
        if not m:
            print("Invalid --range format. Use e.g. --range 1-8")
            sys.exit(1)
        start_idx, end_idx = int(m.group(1)), int(m.group(2))
        blocks = [
            b
            for b in rpg_info["sr_blocks"]
            if start_idx <= b["index"] <= end_idx
        ]
        print_sr_blocks(blocks, prog, chunk_num=args.chunk, max_lines=args.max_lines)
        return

    if args.dspf:
        print_dspf_section(prog, files, rpg_info)
        return

    if args.toc:
        print_toc_section(prog, files, rpg_info, max_lines=args.max_lines)
        return

    # Default mode: Print 5-Part TOC (use --dspf for full field coordinates)
    print_toc_section(prog, files, rpg_info, max_lines=args.max_lines)


if __name__ == "__main__":
    main()
