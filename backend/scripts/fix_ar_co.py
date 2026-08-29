import os

ar_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app", "api", "ar.py"))
with open(ar_path, "r", encoding="utf-8") as f:
    content = f.read()

target = """    sql = text(\"\"\"
        SELECT 
            TRIM(\"DEPOM1\") AS account_type,
            \"ORDOM1\" AS order_no,
            \"ODTOM1\" AS order_date,
            TRIM(\"CNOOM1\") AS customer_code,
            TRIM(\"SEROM1\") AS serial_no,
            TRIM(\"PRDOM1\") AS product_code,
            COALESCE(\"QO1OM1\", 0) AS order_qty1,
            COALESCE(\"QO2OM1\", 0) AS order_qty2,
            (COALESCE(\"QO1OM1\", 0) - COALESCE(\"QR1OM1\", 0)) AS balance_qty1,
            (COALESCE(\"QO2OM1\", 0) - COALESCE(\"QR2OM1\", 0)) AS balance_qty2,
            COALESCE(\"UC1OM1\", 0) AS unit_price1
        FROM iszdta.\"BIKOM1\"
        WHERE TRIM(\"CNOOM1\") = :code
          AND (\"QO1OM1\" > COALESCE(\"QR1OM1\", 0) OR \"QO2OM1\" > COALESCE(\"QR2OM1\", 0))
        ORDER BY \"ODTOM1\" DESC, \"ORDOM1\" DESC
    \"\"\")"""

replacement = """    sql = text(\"\"\"
        SELECT 
            TRIM(\"DEPOM1\") AS account_type,
            \"ORDOM1\" AS order_no,
            \"ODTOM1\" AS order_date,
            TRIM(\"CNOOM1\") AS customer_code,
            TRIM(\"SEROM1\") AS serial_no,
            TRIM(\"PRDOM1\") AS product_code,
            COALESCE(\"QO1OM1\", 0) AS order_qty1,
            COALESCE(\"QO2OM1\", 0) AS order_qty2,
            COALESCE(\"BO1OM1\", 0) AS balance_qty1,
            COALESCE(\"BO2OM1\", 0) AS balance_qty2,
            COALESCE(\"UP1OM1\", 0) AS unit_price1
        FROM iszdta.\"BIKOM1\"
        WHERE TRIM(\"CNOOM1\") = :code
        ORDER BY \"ODTOM1\" DESC, \"ORDOM1\" DESC
    \"\"\")"""

# Normalize line endings
content_norm = content.replace("\r\n", "\n")
target_norm = target.replace("\r\n", "\n")
replacement_norm = replacement.replace("\r\n", "\n")

if target_norm in content_norm:
    content_norm = content_norm.replace(target_norm, replacement_norm)
    with open(ar_path, "w", encoding="utf-8") as f:
        f.write(content_norm)
    print("Successfully patched ar.py with correct BIKOM1 columns!")
else:
    print("Target block not matched in ar.py")
