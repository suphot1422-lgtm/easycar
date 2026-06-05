import fdb
import os

def test_local():
    fdb_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../database/ERP_DB.FDB"))
    print(f"FDB File Path: {fdb_path}")
    print(f"Exists: {os.path.exists(fdb_path)}")
    
    try:
        # Connect to local Firebird file
        con = fdb.connect(
            database=fdb_path,
            user='SYSDBA',
            password='masterkey',
            charset='UTF8'
        )
        print("Connected to Firebird locally!")
        cur = con.cursor()
        cur.execute("SELECT COUNT(*) FROM MT_ERPRM1")
        print("Red plates count (MT_ERPRM1):", cur.fetchone()[0])
        con.close()
    except Exception as e:
        print("Failed to connect:", e)

if __name__ == "__main__":
    test_local()
