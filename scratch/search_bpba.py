import psycopg2
from psycopg2.extras import RealDictCursor

conn = psycopg2.connect("postgresql://opsoft:opsoft123@localhost:5432/opsoft_db")
cursor = conn.cursor(cursor_factory=RealDictCursor)

# Let's get the first 5 main codes (where FMTCDE is null or space)
cursor.execute('SELECT DISTINCT "CIDCDE" as main_code FROM iszdta."BIKCDE" LIMIT 5')
main_codes = cursor.fetchall()
print("Main codes:")
print(main_codes)

# Let's get subcodes for CIDCDE = '21'
cursor.execute('SELECT * FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'21\' AND "FMTCDE" = \'1\' LIMIT 5')
sub_codes = cursor.fetchall()
print("Subcodes for 21:")
for s in sub_codes:
    print(s)

conn.close()
