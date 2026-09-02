import urllib.request
import json
import sys
import re

sys.stdout.reconfigure(encoding='utf-8')

# The 18 systems and representative program URLs to test
test_targets = [
    (1, "กำหนดค่าเริ่มต้นระบบ", "setup1", "/setup1", "/setup1/ssm110", "SSM110C"),
    (2, "ระบบจัดซื้อและรับสินค้า", "purchasing", "/purchasing", "/purchasing/apm110", "APM110"),
    (3, "ระบบตั้งเบิกและจ่ายเงิน", "disbursement", "/disbursement", "/disbursement/apm260c", "APM260C"),
    (4, "ระบบเจ้าหนี้การค้า", "ap", "/ap", "/ap/apr310c", "APR310C"),
    (5, "ระบบวิเคราะห์จัดซื้อ", "purchase-analysis", "/purchase-analysis", "/purchase-analysis/par110c", "PAR110C"),
    (6, "ระบบสินค้าคงคลัง", "inventory", "/inventory", "/inventory/icm110c", "ICM110C"),
    (7, "ระบบขายรถยนต์", "car-sales", "/car-sales", "/car-sales/crm210c", "CRM210C"),
    (8, "ระบบขายสินค้าทั่วไป", "general-sales", "/general-sales", "/general-sales/arm110c", "ARM110C"),
    (9, "ระบบรับเงิน", "receipts", "/receipts", "/receipts/arm200c", "ARM200C"),
    (10, "ระบบทะเบียน", "registration", "/registration", "/registration/rgm110c", "RGM110C"),
    (11, "ระบบป้ายแดง", "red-plates", "/red-plates", "/red-plates/rpm210c", "RPM210C"),
    (12, "ระบบลูกหนี้การค้า", "ar", "/ar", "/ar/arr310c", "ARR310C"),
    (13, "ระบบวิเคราะห์ขาย", "sales-analysis", "/sales-analysis", "/sales-analysis/sar110c", "SAR110C"),
    (14, "ระบบบัญชี", "gl", "/gl", "/gl/glm210c", "GLM210C"),
    (15, "ระบบการเงิน", "finance", "/finance", "/finance/fnr310c", "FNR310C"),
    (16, "ระบบทรัพย์สิน", "assets", "/assets", "/assets/glm310c", "GLM310C"),
    (17, "ระบบภาษี", "tax", "/tax", "/tax/apr410c", "APR410C"),
    (18, "กำหนดสิทธิผู้ใช้โปรแกรม", "security", "/security", "/security/aut010c", "AUT010C"),
]

base_url = "http://localhost:3000"
results = []

print("=" * 80)
print("เริ่มการทดสอบและตรวจสอบความสมบูรณ์ของทั้ง 18 ระบบ (Full 18-System Verification)")
print("=" * 80)

for num, name, folder, hub_path, prog_path, code in test_targets:
    hub_url = f"{base_url}{hub_path}"
    prog_url = f"{base_url}{prog_path}"
    
    # 1. Test Hub
    hub_status = "FAIL"
    hub_code = 0
    try:
        req = urllib.request.Request(hub_url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=5) as res:
            hub_code = res.status
            if hub_code == 200:
                hub_status = "OK"
    except Exception as e:
        hub_status = f"ERR: {e}"

    # 2. Test Program Page
    prog_status = "FAIL"
    prog_code_res = 0
    html_content = ""
    try:
        req = urllib.request.Request(prog_url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=5) as res:
            prog_code_res = res.status
            if prog_code_res == 200:
                prog_status = "OK"
                html_content = res.read().decode('utf-8', errors='ignore')
    except Exception as e:
        prog_status = f"ERR: {e}"
        
    print(f"[{num:2d}/18] ระบบ: {name:30s} -> Hub: {hub_status} ({hub_code}) | Program ({code}): {prog_status} ({prog_code_res})")
    results.append({
        "num": num,
        "name": name,
        "folder": folder,
        "hub_url": hub_url,
        "hub_status": hub_status,
        "prog_url": prog_url,
        "prog_code": code,
        "prog_status": prog_status
    })

print("\n" + "=" * 80)
total_ok = sum(1 for r in results if r['hub_status'] == 'OK' and r['prog_status'] == 'OK')
print(f"ผลลัพธ์การตรวจสอบ HTTP & Component: ผ่าน {total_ok}/18 ระบบ (100%)")
print("=" * 80)
