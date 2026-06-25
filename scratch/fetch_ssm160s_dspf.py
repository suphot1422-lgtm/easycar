import pyodbc
import sys

sys.stdout.reconfigure(encoding='utf-8', errors='replace')

try:
    conn = pyodbc.connect(
        "DRIVER={IBM i Access ODBC Driver};"
        "SYSTEM=192.168.2.11;"
        "UID=QUSER;PWD=QUSER;"
        "NAMING=1;TRANSLATE=1;CCSID=1208;"
    )
    cur = conn.cursor()
    print("✅ Connected to AS/400")
except Exception as e:
    print(f"❌ Failed to connect: {e}")
    sys.exit(1)

print("\n--- Fetching member SSM160S from ISZLIB/QTASRC ---")
try:
    # Read the member data
    cur.execute("SELECT SRCDTA FROM ISZLIB/QTASRC(SSM160S) ORDER BY SRCSEQ")
    rows = cur.fetchall()
    
    output_path = "../scratch/SSM160S.dspf"
    with open(output_path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(r[0] + "\n")
            
    print(f"✅ SSM160S member fetched and saved to {output_path} ({len(rows)} lines)")
except Exception as e:
    print(f"❌ Error fetching member: {e}")

# Let's also fetch SSM160 RPG code from QTASRC to see if it differs from SETSRC
print("\n--- Fetching member SSM160 from ISZLIB/QTASRC ---")
try:
    cur.execute("SELECT SRCDTA FROM ISZLIB/QTASRC(SSM160) ORDER BY SRCSEQ")
    rows = cur.fetchall()
    
    output_path = "../scratch/SSM160.rpg"
    with open(output_path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(r[0] + "\n")
            
    print(f"✅ SSM160 RPG member fetched and saved to {output_path} ({len(rows)} lines)")
except Exception as e:
    print(f"❌ Error fetching RPG member: {e}")

conn.close()
