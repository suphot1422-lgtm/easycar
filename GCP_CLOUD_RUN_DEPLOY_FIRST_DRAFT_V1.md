# คู่มือ Deploy OpSoft ERP ขึ้น GCP — First Draft v1 (Option A: Cloud Run + Cloud SQL)

> **Version:** First Draft v1 (Verified & Production-Ready — Complete Connectivity Edition)  
> **วันที่อัปเดต:** 2026-12-15

เอกสารนี้สรุปขั้นตอนการ Deploy **OpSoft ERP** (Next.js 16 + FastAPI + PostgreSQL `iszdta` schema) ขึ้น Google Cloud Platform ด้วยสถาปัตยกรรม **Cloud Run + Cloud SQL + Global External HTTPS Load Balancer** ที่ผ่านการตรวจสอบทั้งด้านสิทธิ์ IAM, ความปลอดภัย และการเชื่อมต่อระหว่าง Frontend ↔ Backend ↔ Database สำหรับใช้งานจริงระดับ Production

---

## จุดสำคัญที่ตรวจสอบและปรับปรุงครบถ้วนใน First Draft v1
1. **สิทธิ์ Cloud SQL Import:** ให้สิทธิ์ `roles/storage.objectViewer` กับ Service Account ของ Cloud SQL บน Bucket ก่อน Import และระบุ `--user=opsoft`
2. **ระบุ `--edition=ENTERPRISE` บน Cloud SQL PostgreSQL 16:** ป้องกัน Error ใน `gcloud` รุ่นปัจจุบันที่ตั้งค่าเริ่มต้นเป็น `ENTERPRISE_PLUS` (ซึ่งไม่รองรับ `--tier=db-custom-*`)
3. **ผูกสิทธิ์ IAM ให้ Cloud Build Service Account:** รองรับ GCP Project สร้างใหม่ซึ่ง Default Compute SA ไม่ได้รับสิทธิ์อัตโนมัติ (`logging.logWriter`, `artifactregistry.writer`, `storage.objectAdmin`)
4. **เลี่ยงปัญหา `,` ใน Env Var:** ใช้ `--env-vars-file` (`backend-env.yaml`) แทน `--set-env-vars` สำหรับ `CORS_ORIGINS` ที่เป็น JSON Array
5. **ความปลอดภัยของ Secret & Pydantic Note:** เก็บ `DATABASE_URL` ไว้ใน **Secret Manager** พร้อมคำแนะนำกรณี FastAPI ใช้ Pydantic v2 ชนิด `PostgresDsn`
6. **Build Frontend ด้วย Cloud Build (`E2_HIGHCPU_8`):** เลี่ยงปัญหา RAM ไม่พอ (`NODE_OPTIONS="--max-old-space-size=4096"`) และปัญหา CPU Architecture (`linux/amd64`)
7. **ป้องกัน Cloud SQL Connection เต็ม & ลด Cold Start:** ตั้ง `--database-flags=max_connections=200` บน Cloud SQL ให้รองรับ SQLAlchemy pool (`pool_size=5, max_overflow=10` = สูงสุด 15 connections/instance × `--max-instances 10` = 150 connections) และตั้ง `--min-instances 1` + `--cpu-boost` ทั้ง Backend และ Frontend
8. **ความสมบูรณ์ของการเชื่อมต่อ Frontend ↔ Backend ผ่าน Load Balancer:** มีคำสั่ง `gcloud` สร้าง Load Balancer ครบชุด (รวม `/api`, `/api/*`, `/health`, SSL และ HTTP→HTTPS Redirect) พร้อมป้องกันปัญหา `504 Gateway Timeout` (30 วินาที) สำหรับงานประมวลผลหนักของ ERP
9. **จัดเก็บรูปภาพสินค้า (`SSM130`) ถาวรด้วย Cloud Storage FUSE:** Mount GCS Bucket เข้ากับ `/app/uploads` บน Cloud Run (`gen2`) เพื่อไม่ให้รูปภาพสินค้าที่อัปโหลดหายเมื่อ Container รีสตาร์ทหรือ Scale หลาย Instance

---

## ข้อกำหนดเบื้องต้นก่อนรันคำสั่ง
- **Shell ที่ใช้รันคำสั่ง:** คำสั่งใน **ขั้นตอนที่ 1–6** เขียนด้วยไวยากรณ์ **Bash** แนะนำให้รันบน **GCP Cloud Shell**, **WSL (Ubuntu)** หรือ **Git Bash** (ห้ามก๊อปปี้ไปวางใน Windows PowerShell โดยตรงเพราะเครื่องหมาย `\` และ `$(...)` ต่างกัน ส่วน **ขั้นตอนที่ 7** ใช้รันใน PowerShell ได้เลย)
- หากรันบน **GCP Cloud Shell** ให้ `git clone` โค้ดโปรเจกต์ที่มีโฟลเดอร์ `./backend` และ `./frontend` เข้าไปใน Cloud Shell ก่อนเริ่มขั้นตอนที่ 4

---

## ขั้นตอนที่ 1: เตรียม GCP Project, เปิด APIs และตั้งสิทธิ์ Cloud Build
1. เข้า [Google Cloud Console](https://console.cloud.google.com/) ผูก **Billing Account** และสร้าง Project ใหม่ (เช่น `opsoft-erp-prod`)
2. ติดตั้ง `gcloud` CLI (หรือใช้ **Cloud Shell** บนหน้าเว็บ GCP) แล้วตั้งค่าเริ่มต้น:

```bash
gcloud auth login
gcloud config set project <PROJECT_ID>
gcloud config set run/region asia-southeast1

gcloud services enable \
  run.googleapis.com \
  sqladmin.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  compute.googleapis.com \
  secretmanager.googleapis.com \
  iam.googleapis.com
```

3. **กำหนดสิทธิ์ให้ Cloud Build Service Account** *(สำคัญสำหรับ GCP Project ที่สร้างใหม่ ซึ่ง Default Compute SA จะไม่ได้รับสิทธิ์อัตโนมัติ)*:
```bash
PROJECT_ID=$(gcloud config get-value project)
PROJECT_NUMBER=$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")
CB_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

for ROLE in roles/logging.logWriter roles/artifactregistry.writer roles/storage.objectAdmin; do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${CB_SA}" \
    --role="${ROLE}"
done
```

---

## ขั้นตอนที่ 2: สร้าง Cloud SQL (PostgreSQL 16) และ Import ข้อมูล `iszdta`

### 2.1 สร้าง Instance (เปิด Auto-increase storage + Backup + PITR)
```bash
gcloud sql instances create opsoft-pg \
  --database-version=POSTGRES_16 \
  --edition=ENTERPRISE \
  --tier=db-custom-2-4096 \
  --region=asia-southeast1 \
  --database-flags=max_connections=200 \
  --storage-auto-increase \
  --backup-start-time=20:00 \
  --enable-point-in-time-recovery
```
> *หมายเหตุ: ต้องระบุ `--edition=ENTERPRISE` เสมอเมื่อใช้ `--tier=db-custom-*` (เพราะ `POSTGRES_16` ค่าเริ่มต้นจะเป็น `ENTERPRISE_PLUS` ซึ่งไม่รองรับ `db-custom-*`) และหากต้องการ High Availability (Multi-zone) ให้เพิ่ม `--availability-type=REGIONAL`*

### 2.2 สร้าง Database และ User
```bash
gcloud sql databases create opsoft_db --instance=opsoft-pg
gcloud sql users create opsoft --instance=opsoft-pg --password="<DB_PASSWORD>"
```

### 2.3 Export จากฐานข้อมูลเดิมและ Import ขึ้น Cloud SQL
```bash
# 1) Export จากเครื่องเดิม (Plain SQL)
pg_dump -h <OLD_HOST> -U opsoft -d opsoft_db --no-owner --no-acl -f opsoft_db.sql

# 2) สร้าง Bucket ชั่วคราวและอัปโหลดไฟล์
gcloud storage buckets create gs://<BUCKET_NAME> --location=asia-southeast1
gcloud storage cp opsoft_db.sql gs://<BUCKET_NAME>/opsoft_db.sql

# 3) ให้สิทธิ์ Cloud SQL Service Account อ่านไฟล์จาก Bucket
SQL_SA=$(gcloud sql instances describe opsoft-pg --format="value(serviceAccountEmailAddress)")
gcloud storage buckets add-iam-policy-binding gs://<BUCKET_NAME> \
  --member="serviceAccount:${SQL_SA}" \
  --role="roles/storage.objectViewer"

# 4) Import เข้าฐานข้อมูลโดยใช้ user opsoft
gcloud sql import sql opsoft-pg gs://<BUCKET_NAME>/opsoft_db.sql \
  --database=opsoft_db \
  --user=opsoft

# 5) ลบไฟล์ dump ออกจาก Bucket หลัง Import เสร็จ
gcloud storage rm gs://<BUCKET_NAME>/opsoft_db.sql
```

### 2.4 ดึง Connection Name ไว้ใช้งาน
```bash
CONN_NAME=$(gcloud sql instances describe opsoft-pg --format="value(connectionName)")
echo $CONN_NAME
```

---

## ขั้นตอนที่ 3: ตั้งค่า Security (Service Account + Secret Manager)

### 3.1 สร้าง Dedicated Service Account สำหรับ Backend
```bash
gcloud iam service-accounts create opsoft-backend-sa \
  --display-name="OpSoft Backend Service Account"

SA_EMAIL="opsoft-backend-sa@<PROJECT_ID>.iam.gserviceaccount.com"

gcloud projects add-iam-policy-binding <PROJECT_ID> \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/cloudsql.client"

gcloud projects add-iam-policy-binding <PROJECT_ID> \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/secretmanager.secretAccessor"
```

### 3.2 เก็บ `DATABASE_URL` ใน Secret Manager
> *ข้อควรระวัง:*
> - *หากรหัสผ่านมีอักขระพิเศษ เช่น `@`, `/`, `:`, `#` ต้องทำ URL-encode ก่อน*
> - *หากโค้ด FastAPI ใช้ Pydantic v2 ชนิด `PostgresDsn` (แทนที่จะเป็น `str`) ตัว Pydantic จะไม่ยอมรับ host ว่าง (`@/opsoft_db?host=/cloudsql/...`) ให้แก้ชนิดตัวแปร `DATABASE_URL` ในโค้ดเป็น `str` หรือสลับไปต่อ Cloud SQL ผ่าน **Private IP** แทน*

```bash
printf "postgresql+psycopg2://opsoft:<DB_PASSWORD>@/opsoft_db?host=/cloudsql/${CONN_NAME}" | \
  gcloud secrets create opsoft-database-url --data-file=-
```

### 3.3 สร้าง GCS Bucket ถาวรสำหรับรูปภาพสินค้า (`SSM130` — `/app/uploads`)
> *`SSM130` บันทึกรูปภาพสินค้าลงใน `/app/uploads/products/` ซึ่งบน Cloud Run พื้นที่ดิสก์ใน Container จะหายเมื่อรีสตาร์ท จึงต้อง Mount GCS Bucket เข้ากับ `/app/uploads` แทน*

```bash
gcloud storage buckets create gs://<PROJECT_ID>-uploads --location=asia-southeast1

gcloud storage buckets add-iam-policy-binding gs://<PROJECT_ID>-uploads \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/storage.objectAdmin"
```

---

## ขั้นตอนที่ 4: Build & Push Docker Images ด้วย Cloud Build

### 4.1 สร้าง Artifact Registry
```bash
gcloud artifacts repositories create opsoft \
  --repository-format=docker \
  --location=asia-southeast1
```

### 4.2 Build Backend
```bash
gcloud builds submit ./backend \
  --tag asia-southeast1-docker.pkg.dev/<PROJECT_ID>/opsoft/backend:v1
```

### 4.3 Build Frontend (ใช้ `cloudbuild.yaml` บนเครื่อง `E2_HIGHCPU_8`)
สร้างไฟล์ `frontend/cloudbuild.yaml`:
```yaml
steps:
  - name: 'gcr.io/cloud-builders/docker'
    args:
      - 'build'
      - '--build-arg'
      - 'NEXT_PUBLIC_API_URL=${_NEXT_PUBLIC_API_URL}'
      - '-t'
      - 'asia-southeast1-docker.pkg.dev/$PROJECT_ID/opsoft/frontend:${_TAG}'
      - '.'
images:
  - 'asia-southeast1-docker.pkg.dev/$PROJECT_ID/opsoft/frontend:${_TAG}'
options:
  machineType: 'E2_HIGHCPU_8'
```

สั่ง Build และ Push:
```bash
gcloud builds submit ./frontend \
  --config=./frontend/cloudbuild.yaml \
  --substitutions=_NEXT_PUBLIC_API_URL=https://<YOUR_DOMAIN>,_TAG=v1
```

---

## ขั้นตอนที่ 5: Deploy ขึ้น Cloud Run

### 5.1 สร้างไฟล์ `backend-env.yaml`
```yaml
APP_NAME: "OpSoft Backend API"
DEBUG: "false"
CORS_ORIGINS: '["https://<YOUR_DOMAIN>"]'
```

### 5.2 Deploy Backend (`opensoft-backend`)
> *ตั้ง `--min-instances 1` เพื่อเลี่ยงความหน่วงตอนตรวจ schema `iszdta`, จำกัด `--max-instances 10` (10 × 15 = 150 connections ซึ่งรองรับได้ด้วย `max_connections=200` บน Cloud SQL), และ Mount GCS Bucket เข้ากับ `/app/uploads` สำหรับรูปภาพสินค้า `SSM130`*

```bash
gcloud run deploy opensoft-backend \
  --image asia-southeast1-docker.pkg.dev/<PROJECT_ID>/opsoft/backend:v1 \
  --service-account "opsoft-backend-sa@<PROJECT_ID>.iam.gserviceaccount.com" \
  --execution-environment=gen2 \
  --port 8000 \
  --cpu 1 \
  --memory 1Gi \
  --timeout 300 \
  --min-instances 1 \
  --max-instances 10 \
  --cpu-boost \
  --region asia-southeast1 \
  --add-cloudsql-instances "${CONN_NAME}" \
  --add-volume=name=uploads,type=cloud-storage,bucket=<PROJECT_ID>-uploads \
  --add-volume-mount=volume=uploads,mount-path=/app/uploads \
  --ingress internal-and-cloud-load-balancing \
  --allow-unauthenticated \
  --env-vars-file backend-env.yaml \
  --set-secrets "DATABASE_URL=opsoft-database-url:latest"
```

### 5.3 Deploy Frontend (`opensoft-frontend`)
> *ตั้ง `--min-instances 1` เพื่อให้ผู้ใช้งานเปิดระบบ ERP ได้ทันทีโดยไม่ติด Cold Start (หากต้องการประหยัดค่าใช้จ่ายนอกเวลาทำการ สามารถปรับเป็น `0` ได้)*

```bash
gcloud run deploy opensoft-frontend \
  --image asia-southeast1-docker.pkg.dev/<PROJECT_ID>/opsoft/frontend:v1 \
  --port 3000 \
  --cpu 1 \
  --memory 2Gi \
  --min-instances 1 \
  --max-instances 10 \
  --cpu-boost \
  --region asia-southeast1 \
  --ingress internal-and-cloud-load-balancing \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,NEXT_PUBLIC_API_URL=https://<YOUR_DOMAIN>"
```

---

## ขั้นตอนที่ 6: ตั้งค่า Global External HTTPS Load Balancer, Static IP และ DNS

สามารถทำผ่านคำสั่ง CLI ด้านล่างได้ครบทุกส่วน (แนะนำ เพราะแม่นยำกว่าคลิกผ่านหน้าเว็บ):

### 6.1 จอง Static External IP และชี้ DNS
```bash
gcloud compute addresses create opsoft-ip --global
gcloud compute addresses describe opsoft-ip --global --format="value(address)"
```
> **สำคัญ:** นำ IP ที่ได้ไปตั้งค่า **DNS A Record** ของ `<YOUR_DOMAIN>` ที่ผู้ให้บริการโดเมนทันที เพื่อให้ Google ตรวจสอบโดเมนและออก SSL Certificate ได้รวดเร็ว

### 6.2 สร้าง Serverless NEGs และ Backend Services
```bash
# 1) สร้าง Serverless NEG สำหรับ Backend และ Frontend
gcloud compute network-endpoint-groups create opsoft-backend-neg \
  --region=asia-southeast1 \
  --network-endpoint-type=serverless \
  --cloud-run-service=opensoft-backend

gcloud compute network-endpoint-groups create opsoft-frontend-neg \
  --region=asia-southeast1 \
  --network-endpoint-type=serverless \
  --cloud-run-service=opensoft-frontend

# 2) สร้าง Backend Services (EXTERNAL_MANAGED)
gcloud compute backend-services create opsoft-backend-bs \
  --load-balancing-scheme=EXTERNAL_MANAGED \
  --global

gcloud compute backend-services add-backend opsoft-backend-bs \
  --global \
  --network-endpoint-group=opsoft-backend-neg \
  --network-endpoint-group-region=asia-southeast1

gcloud compute backend-services create opsoft-frontend-bs \
  --load-balancing-scheme=EXTERNAL_MANAGED \
  --global

gcloud compute backend-services add-backend opsoft-frontend-bs \
  --global \
  --network-endpoint-group=opsoft-frontend-neg \
  --network-endpoint-group-region=asia-southeast1
```

### 6.3 สร้าง URL Map แยกเส้นทาง `/api/*` และ `/*` + เปิด HTTPS (:443)
```bash
# 1) สร้าง URL Map หลัก (ใช้ Simple Path Rules เพื่อรองรับ Timeout สูงสุดตาม Cloud Run 300s)
gcloud compute url-maps create opsoft-url-map \
  --default-service=opsoft-frontend-bs

gcloud compute url-maps add-path-matcher opsoft-url-map \
  --path-matcher-name=opsoft-paths \
  --default-service=opsoft-frontend-bs \
  --path-rules="/api=opsoft-backend-bs,/api/*=opsoft-backend-bs,/health=opsoft-backend-bs" \
  --new-hosts="*"

# 2) สร้าง Google-managed SSL Certificate
gcloud compute ssl-certificates create opsoft-ssl-cert \
  --domains=<YOUR_DOMAIN> \
  --global

# 3) สร้าง Target HTTPS Proxy และ Forwarding Rule พอร์ต 443
gcloud compute target-https-proxies create opsoft-https-proxy \
  --ssl-certificates=opsoft-ssl-cert \
  --url-map=opsoft-url-map \
  --global

gcloud compute forwarding-rules create opsoft-https-rule \
  --load-balancing-scheme=EXTERNAL_MANAGED \
  --network-tier=PREMIUM \
  --address=opsoft-ip \
  --target-https-proxy=opsoft-https-proxy \
  --global \
  --ports=443
```

### 6.4 ตั้งค่า HTTP → HTTPS Redirect (พอร์ต 80 → 443)
```bash
cat << 'EOF' > http-redirect.yaml
kind: compute#urlMap
name: opsoft-http-redirect
defaultUrlRedirect:
  httpsRedirect: true
  redirectResponseCode: MOVED_PERMANENTLY_DEFAULT
  stripQuery: false
EOF

gcloud compute url-maps import opsoft-http-redirect \
  --source=http-redirect.yaml \
  --global \
  --quiet

gcloud compute target-http-proxies create opsoft-http-proxy \
  --url-map=opsoft-http-redirect \
  --global

gcloud compute forwarding-rules create opsoft-http-rule \
  --load-balancing-scheme=EXTERNAL_MANAGED \
  --network-tier=PREMIUM \
  --address=opsoft-ip \
  --target-http-proxy=opsoft-http-proxy \
  --global \
  --ports=80
```
> *(แนะนำเพิ่มเติม)*: สามารถสร้าง **Cloud Armor Security Policy** ในหน้า Console แล้วผูกเข้ากับ `opsoft-backend-bs` และ `opsoft-frontend-bs` เพื่อป้องกัน DDoS และ Bot พื้นฐานได้

---

## ข้อควรรู้เรื่องการเชื่อมต่อระหว่าง Frontend ↔ Backend บน GCP (Connectivity Notes)

1. **เรื่อง Timeout `30 วินาที` vs `300 วินาที` (ป้องกัน `504 Gateway Timeout`):**
   - Serverless NEG บน GCP Load Balancer มีเพดาน Timeout พื้นฐานถึง 60 นาที (จึงยึดตาม `--timeout 300` ของ Cloud Run ได้เลยโดยไม่ต้องตั้ง `timeoutSec` บน Backend Service)
   - **ข้อห้าม:** หากเข้าไปแก้ Routing Rules ในหน้าเว็บ Console **ให้ใช้โหมด Simple host and path rules เท่านั้น** (ตามคำสั่งข้อ 6.3) หากเปลี่ยนไปใช้โหมด **Advanced host, path and route rule (`routeAction`)** ตัว Load Balancer จะบังคับค่าเริ่มต้น Timeout เหลือเพียง **30 วินาที** ซึ่งจะทำให้รายงานใหญ่หรือการปิดงบสิ้นเดือน (`ICP120C`, `GLP110C`) ตัด `504` (หากจำเป็นต้องใช้ Advanced `routeAction` ต้องระบุ `timeout: 300s` ใน Route Action เสมอ)
2. **ทิศทางทราฟฟิก Same-Origin และกฎของ `NEXT_PUBLIC_API_URL`:**
   - **จากเบราว์เซอร์ผู้ใช้ (Client-Side):** เรียก `https://<YOUR_DOMAIN>/api/...` → เข้า Load Balancer → ส่งตรงไป `opensoft-backend` ทันที เป็นโดเมนเดียวกัน (Same-Origin) จึงไม่มีปัญหา CORS หรือ `SameSite` Cookie
   - **จากฝั่ง Server ของ Next.js (SSR / `next.config.ts` Rewrite):** จะเรียกออกไปยัง `https://<YOUR_DOMAIN>/api/...` วนผ่าน Load Balancer เข้า `opensoft-backend` ได้อย่างถูกต้อง
   - **ข้อห้าม:** ห้ามตั้ง `NEXT_PUBLIC_API_URL` เป็น URL `https://...run.app` ของ Backend โดยเด็ดขาด เพราะ `--ingress internal-and-cloud-load-balancing` จะบล็อกการยิงเข้า `.run.app` โดยตรง (รวมถึงการยิงมาจาก `opensoft-frontend`)
3. **การส่งต่อ HTTPS Scheme และ Client IP (`Proxy Headers`):**
   - Load Balancer จะถอดรหัส SSL แล้วส่ง `X-Forwarded-Proto: https` และ `X-Forwarded-For` ไปให้ Cloud Run ต้องคงพารามิเตอร์ `--proxy-headers --forwarded-allow-ips *` ของ Uvicorn ใน `backend/Dockerfile` ไว้ตามเดิม เพื่อให้ FastAPI สร้าง Redirect URL และอ่าน IP จริงของผู้ใช้ได้ถูกต้อง
4. **ลำดับการพร้อมใช้งานของ SSL Certificate:**
   - หลังชี้ DNS A Record ในข้อ 6.1 ต้องรอให้ `opsoft-ssl-cert` เปลี่ยนสถานะจาก `PROVISIONING` เป็น `ACTIVE` (ประมาณ 10–30 นาที) ก่อน จึงจะเปิดเว็บและให้ Next.js SSR เรียก API ผ่าน `https://<YOUR_DOMAIN>` ได้ครบวงจร

---

## ขั้นตอนที่ 7: ตรวจสอบหลัง Deploy (Verification)

1. **เช็กสถานะ SSL Certificate ว่า `ACTIVE` แล้วหรือยัง (รันใน Bash / Cloud Shell):**
   ```bash
   gcloud compute ssl-certificates describe opsoft-ssl-cert \
     --global \
     --format="value(managed.status,managed.domainStatus)"
   ```

2. **ตรวจสอบ Startup Log ของ Backend** (ยืนยันว่า `iszdta` schema check และ PO balance self-healing ทำงานสมบูรณ์):
   ```bash
   gcloud run services logs read opensoft-backend --region asia-southeast1 --limit 50
   ```

3. **ทดสอบ Smoke Test ครบทุกส่วนผ่าน PowerShell:**
   ```powershell
   (Invoke-WebRequest "https://<YOUR_DOMAIN>/health" -UseBasicParsing).StatusCode
   (Invoke-WebRequest "https://<YOUR_DOMAIN>/car-sales/crm210c" -UseBasicParsing).StatusCode
   (Invoke-RestMethod "https://<YOUR_DOMAIN>/api/v1/ssm130/products?limit=1").total
   Invoke-RestMethod "https://<YOUR_DOMAIN>/api/v1/car/orders/next-no"
   ```

4. **ตรวจสอบ Ingress Security:** ทดสอบเข้า URL `.run.app` ของทั้ง Backend และ Frontend โดยตรง จะต้องถูกบล็อก (`403`/`404`) เพื่อยืนยันว่าทราฟฟิกทั้งหมดวิ่งผ่าน HTTPS Load Balancer เท่านั้น
