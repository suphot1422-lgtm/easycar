import sys
import firebirdsql

def test_connection():
    print("Testing connection to temp-firebird using firebirdsql...")
    try:
        con = firebirdsql.connect(
            host='temp-firebird',
            database='/database.fdb',
            user='SYSDBA',
            password='masterkey',
            charset='tis620'
        )
        print("Successfully connected to Firebird using pure Python driver!")
        cur = con.cursor()
        cur.execute("SELECT COUNT(*) FROM MT_ERPVM1")
        row = cur.fetchone()
        print(f"Number of vendors (MT_ERPVM1): {row[0]}")
        con.close()
    except Exception as e:
        print("Connection failed:", e)

if __name__ == "__main__":
    test_connection()
