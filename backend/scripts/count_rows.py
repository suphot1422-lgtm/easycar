import sys
import firebirdsql

def count_rows():
    print("Connecting to Firebird...")
    try:
        con = firebirdsql.connect(
            host='temp-firebird',
            database='/database.fdb',
            user='SYSDBA',
            password='masterkey',
            charset='tis620'
        )
        cur = con.cursor()
        
        # Query all user tables
        cur.execute("""
            SELECT RDB$RELATION_NAME 
            FROM RDB$RELATIONS 
            WHERE RDB$SYSTEM_FLAG = 0 AND RDB$VIEW_BLR IS NULL
            ORDER BY RDB$RELATION_NAME
        """)
        tables = [row[0].strip() for row in cur.fetchall()]
        print(f"Found {len(tables)} user tables. Querying row counts...")
        
        table_counts = []
        for table in tables:
            try:
                cur.execute(f"SELECT COUNT(*) FROM {table}")
                count = cur.fetchone()[0]
                table_counts.append((table, count))
            except Exception as e:
                table_counts.append((table, -1)) # Error querying table
                
        con.close()
        
        # Sort by count descending
        table_counts.sort(key=lambda x: x[1], reverse=True)
        
        print("\n--- Table Row Counts (Descending) ---")
        for table, count in table_counts:
            if count > 0:
                print(f"{table:30}: {count} rows")
            elif count == 0:
                print(f"{table:30}: 0 rows (Empty)")
            else:
                print(f"{table:30}: ERROR querying")
                
    except Exception as e:
        print("Failed:", e)

if __name__ == "__main__":
    count_rows()
