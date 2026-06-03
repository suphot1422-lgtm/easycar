"""
Seed script: Import all_main_codes_details.txt data into PostgreSQL database.
Run with: poetry run python scripts/seed_codes.py
"""
import re
import sys
import os

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from sqlalchemy.orm import Session
from app.database import engine, Base
from app.models import SetupCode, MainCodeCategory


def parse_main_codes_file(filepath: str) -> list[dict]:
    """Parse all_main_codes_details.txt into structured records"""
    records = []

    with open(filepath, "r", encoding="utf-8") as f:
        content = f.read()

    # Match main code blocks
    # Format: "- CODE: Thai_Name (Eng_Name)"
    main_pattern = re.compile(
        r"^- ([^:]+):\s*(.+?)(?:\s*\((.+?)\))?\s*$", re.MULTILINE
    )
    # Format: "* SUBCODE: Thai=..., Eng=..., VA1=..., VA2=..., DT1=..., AC1=..., ABB=..., STS=..."
    sub_pattern = re.compile(
        r"^\s+\*\s+([^:]+):\s+Thai=([^,]*),\s*Eng=([^,]*),\s*VA1=([^,]*),\s*VA2=([^,]*),\s*DT1=([^,]*),\s*AC1=([^,]*),\s*ABB=([^,]*),\s*STS=(\w+)",
        re.MULTILINE
    )

    # Split by main code sections
    sections = re.split(r"^- ", content, flags=re.MULTILINE)

    for section in sections[1:]:  # Skip header
        lines = section.split("\n")
        first_line = lines[0].strip()

        # Parse main code line
        m = re.match(r"^([^:]+):\s*(.+?)(?:\s*\((.+?)\))?\s*$", first_line)
        if not m:
            continue

        main_code = m.group(1).strip()
        thai_name = m.group(2).strip() if m.group(2) else None
        eng_name = m.group(3).strip() if m.group(3) else None

        # Parse sub codes from section
        sub_codes = []
        for sub_m in sub_pattern.finditer(section):
            sub_code = sub_m.group(1).strip()
            thai = sub_m.group(2).strip() or None
            eng = sub_m.group(3).strip() or None
            va1 = sub_m.group(4).strip()
            va2 = sub_m.group(5).strip()
            dt1 = sub_m.group(6).strip()
            ac1 = sub_m.group(7).strip()
            abb = sub_m.group(8).strip()
            sts = sub_m.group(9).strip()

            sub_codes.append({
                "main_code": main_code,
                "sub_code": sub_code,
                "thai_name": thai,
                "eng_name": eng,
                "value1": va1 if va1 and va1 != "0" else None,
                "value2": va2 if va2 and va2 not in ("0", "None") else None,
                "date1": None if dt1 == "None" else dt1,
                "account1": ac1 if ac1 and ac1 not in ("0", "None", "") else None,
                "abbreviation": abb if abb else None,
                "status": sts if sts in ("A", "I") else "A",
            })

        records.append({
            "main_code": main_code,
            "thai_name": thai_name,
            "eng_name": eng_name,
            "sub_codes": sub_codes,
        })

    return records


def seed(filepath: str):
    print(f"Creating tables...")
    Base.metadata.create_all(bind=engine)

    print(f"Parsing {filepath}...")
    data = parse_main_codes_file(filepath)
    print(f"  Found {len(data)} main codes")

    total_subs = sum(len(d["sub_codes"]) for d in data)
    print(f"  Found {total_subs} sub codes total")

    with Session(engine) as db:
        # Clear existing data
        print("Clearing existing data...")
        db.query(SetupCode).delete()
        db.query(MainCodeCategory).delete()
        db.commit()

        # Insert
        print("Inserting main codes...")
        for item in data:
            cat = MainCodeCategory(
                main_code=item["main_code"],
                thai_name=item["thai_name"],
                eng_name=item["eng_name"],
                sub_count=len(item["sub_codes"]),
            )
            db.add(cat)

            for sub in item["sub_codes"]:
                db.add(SetupCode(**sub, created_by="SEED"))

        db.commit()
        print(f"SUCCESS: Seeded {len(data)} main codes and {total_subs} sub codes")


if __name__ == "__main__":
    seed_file = sys.argv[1] if len(sys.argv) > 1 else "../../all_main_codes_details.txt"
    seed(seed_file)
