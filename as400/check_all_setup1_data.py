import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

setup1_tables = {
    "ssm110 (System Codes)": "iszdta.\"BIKCDE\"",
    "ssm111 (Doc Numbers)": "iszdta.\"BIKNB1\"",
    "ssm120-VM (Creditors)": "iszdta.vendors",
    "ssm120-CM (Debtors)": "iszdta.\"BIKCMY\"",
    "ssm130 (Products)": "iszdta.setup_products",
    "ssm160 (Sales Targets)": "iszdta.\"BIKBG1\"",
    "ssm170 (Opening Inv)": "iszdta.\"BIKKB3\"",
    "ssm180 (Frame Numbers)": "iszdta.\"BIKSTY\"",
    "ssm200 (AR Outstanding)": "iszdta.\"BIKAM1\"",
    "ssm210 (AR Payments)": "iszdta.\"BIKAM2\"",
    "ssm220 (AP Outstanding)": "iszdta.\"BIKOM1\"",
    "ssm230 (AP Payments)": "iszdta.\"BIKOM3\"",
    "ssm250 (Input Tax)": "iszdta.\"BIKIT1\"",
}

print(f"{'Program':<30} | {'Table Name':<25} | {'Row Count':>10}")
print("-" * 75)
for prog, tbl in setup1_tables.items():
    try:
        cur.execute(f"SELECT COUNT(*) FROM {tbl}")
        count = cur.fetchone()[0]
        print(f"{prog:<30} | {tbl:<25} | {count:>10,}")
    except Exception as e:
        print(f"{prog:<30} | {tbl:<25} | {'ERROR':>10} ({str(e).strip()})")
        conn.rollback()

conn.close()
