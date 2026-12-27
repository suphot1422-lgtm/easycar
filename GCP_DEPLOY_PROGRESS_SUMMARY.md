# สรุปความคืบหน้าการ Deploy ระบบ OpSoft ERP ขึ้น Google Cloud Platform (GCP)

> **วันที่อัปเดต:** 2026-12-18  
> **Project ID:** `opsoft-erp-prod` | **Region:** `asia-southeast1` (สิงคโปร์) | **Domain:** `https://opensoft.in.th`

---

## 1. ภาพรวมสถานะปัจจุบัน

**Deploy ระบบ OpSoft ERP ขึ้น GCP เสร็จสมบูรณ์และเปิดใช้งานจริงที่ `https://opensoft.in.th` แล้ว** ทั้ง Cloud SQL (`opsoft-pg`), `opensoft-backend`, `opensoft-frontend`, Cloud DNS, Global External HTTPS Load Balancer และ Google-managed SSL (`opsoft-ssl-cert`) ทำงานผ่านทุกการทดสอบแล้ว (คงเหลือเพียงการอัปเดตโค้ดใหม่จาก GitHub และเพิ่มโดเมน `.ไทย` หากต้องการในภายหลัง)

---

## 2. สิ่งที่ดำเนินการเสร็จสิ้นแล้ว

### ขั้นตอนที่ 1: เตรียม GCP Project, Billing และสิทธิ์ระบบ
- เชื่อมต่อ Billing Account (`0122C3-DC45BD-5DFCEA`) เข้ากับโปรเจกต์ `opsoft-erp-prod` เรียบร้อย *(โดยปลดการเชื่อมต่อจาก `project-877cd117-7b8e-4502-8c2` เพื่อให้อยู่ในโควตา 5 โปรเจกต์)*
- เปิดใช้งาน APIs ที่จำเป็นครบถ้วน (`run`, `sqladmin`, `artifactregistry`, `cloudbuild`, `compute`, `secretmanager`, `iam`, `servicenetworking`)
- กำหนดสิทธิ์ IAM (`logging.logWriter`, `artifactregistry.writer`, `storage.objectAdmin`) ให้กับ Cloud Build Service Account

### ขั้นตอนที่ 2: สร้างฐานข้อมูล Cloud SQL และย้ายข้อมูลจาก Coolify
- **ตั้งค่า Private Network (VPC Peering):** เนื่องจากนโยบายความปลอดภัยขององค์กร (`constraints/sql.restrictPublicIp`) ไม่อนุญาตให้เปิด Public IP จึงตั้งค่า Private Services Access บน VPC `default`
- **สร้าง Cloud SQL (`opsoft-pg`):**
  - PostgreSQL 16 (`ENTERPRISE`, Tier `db-custom-2-4096`)
  - ใช้ **Private IP เท่านั้น** (`10.31.0.3`)
  - ปรับ `max_connections=200` เพื่อรองรับ Connection Pool ของ Backend เมื่อ Scale สูงสุด
  - เปิด Auto-increase storage, Backup อัตโนมัติ และ Point-in-Time Recovery (PITR)
- **ย้ายข้อมูลล่าสุด (`iszdta` schema):**
  - สร้างฐานข้อมูล `opsoft_db` และผู้ใช้ `opsoft`
  - Dump ข้อมูลล่าสุดจากเซิร์ฟเวอร์ Coolify (`72.61.148.36`, PostgreSQL 17.7) ด้วย Docker `postgres:17` (ขนาดไฟล์ ~18 MB) และปรับคำสั่งให้เข้ากันได้กับ PostgreSQL 16
  - Import เข้าสู่ `opsoft-pg` สำเร็จ และลบไฟล์ dump ชั่วคราวออกจาก Cloud Storage และ Cloud Shell เรียบร้อย

### ขั้นตอนที่ 3: ความปลอดภัย, Secret Manager และที่เก็บรูปภาพถาวร
- **Service Account (`opsoft-backend-sa`):** สร้างบัญชีสำหรับ Backend พร้อมสิทธิ์ `roles/cloudsql.client` และ `roles/secretmanager.secretAccessor`
- **Secret Manager (`opsoft-database-url`):** บันทึก `DATABASE_URL` (เชื่อมต่อผ่าน Unix Socket `/cloudsql/opsoft-erp-prod:asia-southeast1:opsoft-pg`) พร้อมเข้ารหัสรหัสผ่านเรียบร้อย
- **Cloud Storage ถาวร (`gs://opsoft-erp-prod-uploads`):** สร้าง Bucket และให้สิทธิ์ `roles/storage.objectAdmin` เพื่อใช้ Mount เข้ากับ `/app/uploads` บน Cloud Run ป้องกันรูปภาพสินค้า (`SSM130`) หายเมื่อ Container รีสตาร์ท

### ขั้นตอนที่ 4 & ทดสอบ Backend (เสร็จสมบูรณ์): Build และทดสอบเชื่อมต่อ Cloud SQL จริง
- สร้าง Artifact Registry (`opsoft` ที่ `asia-southeast1`) สำหรับเก็บ Docker Image
- Clone ซอร์สโค้ดล่าสุดจาก GitHub (`longevityawaken-debug/opensoft`) ลงใน Cloud Shell แล้ว
- **Build & Push Backend (`Step 4.2`) สำเร็จ:** `asia-southeast1-docker.pkg.dev/opsoft-erp-prod/opsoft/backend:v1` (`STATUS: SUCCESS`, ใช้เวลา 2 นาที 1 วินาที)
- **ทดสอบ Deploy `opensoft-backend` (`opensoft-backend-00001-r2q`) สำเร็จ:**
  - เชื่อมต่อ Cloud SQL (`10.31.0.3`) ผ่าน Direct VPC Egress (`--network=default`, `--subnet=default`, `--vpc-egress=private-ranges-only`) และ Mount GCS `/app/uploads` สำเร็จ
  - ทดสอบ `/health` → `{"status":"ok","db_connected":true,"version":"1.0.0"}`
  - ทดสอบ `/api/v1/ssm130/products?limit=1` → ดึงข้อมูลจริงจาก `iszdta` ได้สำเร็จ (`total: 1106`)
- **ข้อค้นพบสำคัญด้านความปลอดภัย (Org Policy):** องค์กรเปิดใช้ `constraints/iam.allowedPolicyMemberDomains` ซึ่งบล็อกการเปิด `allUsers` (`--allow-unauthenticated`) บน Cloud Run โดยตรง *(ต้องจัดการในขั้นตอนที่ 5–6 ด้วย `--no-invoker-iam-check`, การยกเว้น Org Policy เฉพาะโปรเจกต์, หรือเปิดใช้ IAP บน Load Balancer)*
- อัปเดตคู่มือ [GCP_CLOUD_RUN_DEPLOY_FIRST_DRAFT_V1.md](file:///c:/opSoft/GCP_CLOUD_RUN_DEPLOY_FIRST_DRAFT_V1.md) เพิ่มเรื่อง `max_connections=200` และการ Mount GCS สำหรับรูปภาพสินค้าแล้ว

---

## 3. สิ่งที่ดำเนินการเสร็จสิ้นแล้ว — ส่วนที่ 2 (2026-12-18): โดเมน, Frontend, Cloud Run และ HTTPS Load Balancer

### ขั้นตอนที่ 1 (ต่อ): Static IP, Google Cloud DNS และ THNIC (`opensoft.in.th`)
- จอง Global Static External IP (`opsoft-ip`) ได้ IP **`34.54.31.122`**
- เปิดใช้ `dns.googleapis.com` และสร้าง Cloud DNS Managed Zone (`opensoft-in-th`) สำหรับ `opensoft.in.th.` พร้อมสร้าง **A Record** ชี้ไปที่ `34.54.31.122` (`TTL: 300`)
- เปลี่ยน Nameserver ใน THNIC จาก `ns-inactive.thnic.co.th` เป็น Google Cloud DNS ทั้ง 4 ตัว (`ns-cloud-e1` ถึง `ns-cloud-e4.googledomains.com`) และยืนยันผล `dig +short A opensoft.in.th @8.8.8.8` → `34.54.31.122`

### ขั้นตอนที่ 4.3: Build & Push Frontend (`frontend:v1`)
- สร้าง `frontend/cloudbuild.yaml` (เครื่อง `E2_HIGHCPU_8`) ฝัง `NEXT_PUBLIC_API_URL=https://opensoft.in.th`
- Build & Push `asia-southeast1-docker.pkg.dev/opsoft-erp-prod/opsoft/frontend:v1` สำเร็จ (`STATUS: SUCCESS`, ใช้เวลา 5 นาที 39 วินาที, จากซอร์สโค้ดชุดเดียวกับ `backend:v1` วันที่ 15 ธ.ค.)

### ขั้นตอนที่ 5: Deploy Backend & Frontend ขึ้น Cloud Run
- อัปเดต `backend-env.yaml` (`CORS_ORIGINS: '["https://opensoft.in.th"]'`) และ Deploy `opensoft-backend` (`opensoft-backend-00002-j2k`) พร้อม Direct VPC Egress, Cloud SQL, Secret Manager และ GCS Mount `/app/uploads`
- Deploy `opensoft-frontend` (`opensoft-frontend-00002-5sl`, พอร์ต `3000`, `2Gi` RAM, `--min-instances 1`)
- ตั้งค่า `--ingress internal-and-cloud-load-balancing` และใช้ **`--no-invoker-iam-check`** ทั้ง 2 Service เพื่อผ่านข้อจำกัด Org Policy (`constraints/iam.allowedPolicyMemberDomains`) โดยยังบล็อกการเข้า `.run.app` โดยตรง

### ขั้นตอนที่ 6 & 7: Global External HTTPS Load Balancer, SSL และ Verification
- สร้าง Serverless NEGs (`opsoft-backend-neg`, `opsoft-frontend-neg`) และ Backend Services (`opsoft-backend-bs`, `opsoft-frontend-bs` แบบ `EXTERNAL_MANAGED`)
- สร้าง URL Map (`opsoft-url-map`) แยก `/api`, `/api/*`, `/health` → Backend และ `/*` → Frontend
- สร้าง Google-managed SSL (`opsoft-ssl-cert` สำหรับ `opensoft.in.th`), Target HTTPS Proxy (`opsoft-https-proxy`), Forwarding Rule `:443` (`opsoft-https-rule`) และ HTTP → HTTPS Redirect `:80` (`opsoft-http-redirect`, `opsoft-http-proxy`, `opsoft-http-rule`)
- **ผลตรวจรับระบบจริงผ่าน `https://opensoft.in.th`:**
  - `GET https://opensoft.in.th/health` → `HTTP/2 200` (`{"status":"ok","db_connected":true,"version":"1.0.0"}`)
  - `GET https://opensoft.in.th/api/v1/ssm130/products?limit=1` → `HTTP/2 200` (`total: 1106` จาก Cloud SQL `iszdta`)
  - `GET http://opensoft.in.th` → `HTTP/1.1 301` Redirect ไป `https://opensoft.in.th:443/`
  - เข้า `.run.app` ของทั้ง Backend และ Frontend โดยตรง → `HTTP/2 404` (ถูกบล็อกตามมาตรฐานความปลอดภัย)

---

## 4. สิ่งที่ทำเพิ่มเติมได้ในอนาคต (Optional)

| ลำดับ | รายการ | รายละเอียด |
|---|---|---|
| **1** | **ซิงค์โค้ดล่าสุดจาก GitHub (`v2`)** | ตั้งค่า GitHub Personal Access Token (`git config --global credential.helper store`) ใน Cloud Shell แล้ว `git pull` เพื่อ Build/Deploy `v2` หากมีคอมมิตใหม่หลังวันที่ 15 ธ.ค. |
| **2** | **เพิ่มโดเมน `.ไทย`** | แปลงชื่อโดเมนภาษาไทยเป็น Punycode (`xn--...`), สร้าง Cloud DNS Zone + ชี้ Nameserver ใน THNIC และเพิ่มเข้า `opsoft-ssl-cert` / Redirect มาที่ `https://opensoft.in.th` |
| **3** | **ทดสอบ UI ผ่านเบราว์เซอร์** | เปิด `https://opensoft.in.th` เพื่อตรวจหน้าจอ ERP, การอัปโหลด/แสดงรูปภาพ `SSM130` และเมนูหลักต่างๆ |
