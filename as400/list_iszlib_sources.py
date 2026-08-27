import pyodbc

conn = pyodbc.connect(
    'DRIVER={IBM i Access ODBC Driver};SYSTEM=192.168.2.11;UID=QUSER;PWD=QUSER',
    readonly=True
)
cur = conn.cursor()

# ดู member แต่ละ source file ว่ามี attribute อะไรบ้าง (RPGLE vs RPG)
# ใช้ QSYS2.SYSPARTITIONSTAT หรือ QSYS2.SYSTABLES
# ดู attribute จาก QSYS2.SYSPARTITIONSTAT
sql = """
    SELECT 
        SOURCE_FILE,
        SOURCE_TYPE,
        COUNT(*) AS MEMBER_COUNT
    FROM QSYS2.SYSSRCPF_MEMBERS 
    WHERE SOURCE_LIBRARY = 'ISZLIB'
      AND SOURCE_TYPE IN ('RPGLE', 'SQLRPGLE', 'DSPF', 'PF', 'LF', 'CLP', 'CLLE')
    GROUP BY SOURCE_FILE, SOURCE_TYPE
    ORDER BY SOURCE_FILE, SOURCE_TYPE
"""
try:
    cur.execute(sql)
    rows = cur.fetchall()
    print("Source file breakdown by type:")
    for r in rows:
        print(f"  {r[0]:15s} {r[1]:10s} {r[2]:5d} members")
except Exception as e:
    print(f"Error with SYSSRCPF_MEMBERS: {e}")
    # ลองวิธีอื่น
    sql2 = """
        SELECT SRCFILE, SRCMBR, SRCTYPE
        FROM TABLE(QSYS2.IFS_READ(
            PATH_NAME => '/QSYS.LIB/ISZLIB.LIB'
        ))
    """
    try:
        cur.execute(sql2)
    except Exception as e2:
        print(f"Error 2: {e2}")

conn.close()
