// ===================================================================
// 18 ระบบหลักตามโครงสร้าง AS/400 จาก Menu-App (CL).xlsx
// (ไม่มีระบบเงินเดือนและระบบบริการ)
// ===================================================================

export interface MenuItem {
  id: string
  label: string
  fullLabel: string
  code: string
  href: string
  group?: string
  subitems?: string[]
  hidden?: boolean
}

export interface MenuCategory {
  id: string
  name: string
  items: MenuItem[]
}

export interface SystemSection {
  number: number
  id: string
  name: string
  key: string
  iconName: string
  href: string
  hidden?: boolean
  categories: MenuCategory[]
}

export const MENU_SYSTEMS: SystemSection[] = [
  {
    "number": 1,
    "id": "setup",
    "name": "กำหนดค่าเริ่มต้นระบบ",
    "key": "setup",
    "iconName": "Settings2",
    "href": "/setup1",
    "categories": [
      {
        "id": "setup-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "setup-cat-1-item-1",
            "label": "ข้อมูลรหัสพื้นฐานระบบ",
            "fullLabel": "ข้อมูลรหัสพื้นฐานระบบ (SSM110C)",
            "code": "SSM110C",
            "href": "/setup1/ssm110"
          },
          {
            "id": "setup-cat-1-item-2",
            "label": "เลขที่เริ่มต้นของเอกสาร",
            "fullLabel": "เลขที่เริ่มต้นของเอกสาร (SSM111C)",
            "code": "SSM111C",
            "href": "/setup1/ssm111"
          },
          {
            "id": "setup-cat-1-item-3",
            "label": "รหัสเจ้าหนี้/ลูกหนี้",
            "fullLabel": "รหัสเจ้าหนี้/ลูกหนี้ (SSM120C)",
            "code": "SSM120C",
            "href": "/setup1/ssm120"
          },
          {
            "id": "setup-cat-1-item-4",
            "label": "รหัสและข้อมูลพนักงานขาย",
            "fullLabel": "รหัสและข้อมูลพนักงานขาย (PRM170C)",
            "code": "PRM170C",
            "href": "/setup1/prm170"
          },
          {
            "id": "setup-cat-1-item-5",
            "label": "รหัสและชื่อของสินค้า",
            "fullLabel": "รหัสและชื่อของสินค้า (SSM130C)",
            "code": "SSM130C",
            "href": "/setup1/ssm130"
          },
          {
            "id": "setup-cat-1-item-6",
            "label": "เป้าหมายของยอดขาย",
            "fullLabel": "เป้าหมายของยอดขาย (SSM160C)",
            "code": "SSM160C",
            "href": "/setup1/ssm160"
          },
          {
            "id": "setup-cat-1-item-7",
            "label": "สินค้าคงเหลือต้นงวด",
            "fullLabel": "สินค้าคงเหลือต้นงวด (SSM170C)",
            "code": "SSM170C",
            "href": "/setup1/ssm170"
          },
          {
            "id": "setup-cat-1-item-8",
            "label": "รหัสและชื่อของชนิดงาน",
            "fullLabel": "รหัสและชื่อของชนิดงาน (SSM180C)",
            "code": "SSM180C",
            "href": "/setup1/ssm180"
          },
          {
            "id": "setup-cat-1-item-9",
            "label": "ยอดลูกหนี้คงเหลือ",
            "fullLabel": "ยอดลูกหนี้คงเหลือ (SSM200)",
            "code": "SSM200",
            "href": "/setup1/ssm200"
          },
          {
            "id": "setup-cat-1-item-10",
            "label": "รับเงินลูกหนี้ต้นงวด",
            "fullLabel": "รับเงินลูกหนี้ต้นงวด (SSM210)",
            "code": "SSM210",
            "href": "/setup1/ssm210"
          },
          {
            "id": "setup-cat-1-item-11",
            "label": "ยอดเจ้าหนี้คงเหลือ",
            "fullLabel": "ยอดเจ้าหนี้คงเหลือ (SSM220)",
            "code": "SSM220",
            "href": "/setup1/ssm220"
          },
          {
            "id": "setup-cat-1-item-12",
            "label": "จ่ายเงินเจ้าหนี้ต้นงวด",
            "fullLabel": "จ่ายเงินเจ้าหนี้ต้นงวด (SSM230)",
            "code": "SSM230",
            "href": "/setup1/ssm230"
          }
        ]
      },
      {
        "id": "setup-cat-2",
        "name": "รายงาน",
        "items": [
          {
            "id": "setup-cat-2-item-1",
            "label": "ข้อมูลรหัสพื้นฐานของระบบ",
            "fullLabel": "รายงานข้อมูลรหัสพื้นฐานของระบบ (SSR110C)",
            "code": "SSR110C",
            "href": "/setup1/reports?r=ssr110"
          },
          {
            "id": "setup-cat-2-item-2",
            "label": "รหัสและชื่อของลูกหนี้",
            "fullLabel": "รายงานรหัสและชื่อของลูกหนี้ (SSR120)",
            "code": "SSR120",
            "href": "/setup1/reports?r=ssr120",
            "subitems": [
              "- เรียงตามรหัสลูกหนี้",
              "- เรียงตามรหัสลูกหนี้และแผนก"
            ]
          },
          {
            "id": "setup-cat-2-item-3",
            "label": "รหัสและชื่อของเจ้าหนี้",
            "fullLabel": "รายงานรหัสและชื่อของเจ้าหนี้ (SSR140)",
            "code": "SSR140",
            "href": "/setup1/reports?r=ssr140",
            "subitems": [
              "- เรียงตามรหัสเจ้าหนี้",
              "- เรียงตามรหัสเจ้าหนี้และแผนก",
              "- เรียงตามชื่อของเจ้าหนี้"
            ]
          },
          {
            "id": "setup-cat-2-item-4",
            "label": "รหัสและชื่อของสินค้า",
            "fullLabel": "รายงานรหัสและชื่อของสินค้า (SSR130)",
            "code": "SSR130",
            "href": "/setup1/reports?r=ssr130"
          },
          {
            "id": "setup-cat-2-item-5",
            "label": "เป้าหมายของยอดขาย",
            "fullLabel": "รายงานเป้าหมายของยอดขาย (SSR160)",
            "code": "SSR160",
            "href": "/setup1/reports?r=ssr160",
            "subitems": [
              "- เรียงตามรหัสสินค้า",
              "- เรียงตามรหัสลูกค้าและรหัสสินค้า"
            ]
          },
          {
            "id": "setup-cat-2-item-6",
            "label": "สินค้าและวัตถุดิบคงเหลือ",
            "fullLabel": "รายงานสินค้าและวัตถุดิบคงเหลือ (ICR310C)",
            "code": "ICR310C",
            "href": "/setup1/reports?r=ir310",
            "subitems": [
              "- สินค้าประเภททั่วไป",
              "- สินค้าประเภทรัพย์สิน"
            ]
          },
          {
            "id": "setup-cat-2-item-7",
            "label": "สินค้าคงเหลือต้นงวด",
            "fullLabel": "รายงานสินค้าคงเหลือต้นงวด (ICR210C)",
            "code": "ICR210C",
            "href": "/setup1/reports?r=ir210"
          },
          {
            "id": "setup-cat-2-item-8",
            "label": "รหัสและชื่อของชนิดงาน",
            "fullLabel": "รายงานรหัสและชื่อของชนิดงาน (SSR180)",
            "code": "SSR180",
            "href": "/setup1/reports?r=ssr180"
          },
          {
            "id": "setup-cat-2-item-9",
            "label": "เคลื่อนไหวระบบลูกหนี้",
            "fullLabel": "รายงานเคลื่อนไหวระบบลูกหนี้ (SSR210)",
            "code": "SSR210",
            "href": "/setup1/reports?r=ssr210"
          },
          {
            "id": "setup-cat-2-item-10",
            "label": "เคลื่อนไหวระบบเจ้าหนี้",
            "fullLabel": "รายงานเคลื่อนไหวระบบเจ้าหนี้ (SSR230)",
            "code": "SSR230",
            "href": "/setup1/reports?r=ssr230"
          }
        ]
      }
    ]
  },
  {
    "number": 2,
    "id": "purchasing",
    "name": "ระบบจัดซื้อและรับสินค้า",
    "key": "purchasing",
    "iconName": "ShoppingCart",
    "href": "/purchasing",
    "categories": [
      {
        "id": "purchasing-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "purchasing-cat-1-item-1",
            "label": "เปิดและพิมพ์ใบขอเสนอซื้อ",
            "fullLabel": "เปิดและพิมพ์ใบขอเสนอซื้อ",
            "code": "",
            "href": "/purchasing?action=เปิดและพิมพ์ใบขอเสนอซื้อ",
            "hidden": true
          },
          {
            "id": "purchasing-cat-1-item-2",
            "label": "บันทึกและพิมพ์ใบสั่งซื้อ อ้างใบขอเสนอซื้อ",
            "fullLabel": "บันทึกและพิมพ์ใบสั่งซื้อ อ้างใบขอเสนอซื้อ",
            "code": "",
            "href": "/purchasing?action=บันทึกและพิมพ์ใบสั่งซื้อ อ้างใบขอเสนอซื้อ",
            "hidden": true
          },
          {
            "id": "purchasing-cat-1-item-3",
            "label": "ใบสั่งซื้อ",
            "fullLabel": "ใบสั่งซื้อ (APM110)",
            "code": "APM110",
            "href": "/purchasing/apm110"
          },
          {
            "id": "purchasing-cat-1-item-4",
            "label": "ยกเลิกหรือพิมพ์ใบสั่งซื้อ",
            "fullLabel": "ยกเลิกหรือพิมพ์ใบสั่งซื้อ (APM120)",
            "code": "APM120",
            "href": "/purchasing/apm120"
          },
          {
            "id": "purchasing-cat-1-item-5",
            "label": "ใบรับสินค้าผ่านใบสั่งซื้อ",
            "fullLabel": "ใบรับสินค้าผ่านใบสั่งซื้อ (APM130)",
            "code": "APM130",
            "href": "/purchasing/apm130"
          },
          {
            "id": "purchasing-cat-1-item-6",
            "label": "ใบรับสินค้าทั่วไป",
            "fullLabel": "ใบรับสินค้าทั่วไป (APM140)",
            "code": "APM140",
            "href": "/purchasing/apm140"
          },
          {
            "id": "purchasing-cat-1-item-7",
            "label": "ใบลดหนี้/ใบเพิ่มหนี้",
            "fullLabel": "ใบลดหนี้/ใบเพิ่มหนี้ (APM150)",
            "code": "APM150",
            "href": "/purchasing/apm150"
          },
          {
            "id": "purchasing-cat-1-item-8",
            "label": "เลือกใบสั่งซื้อรถยนต์",
            "fullLabel": "เลือกใบสั่งซื้อรถยนต์ (APM135)",
            "code": "APM135",
            "href": "/purchasing/apm135",
            "hidden": true
          },
          {
            "id": "purchasing-cat-1-item-9",
            "label": "พ่นกันสนิม/ล้างรถ",
            "fullLabel": "พ่นกันสนิม/ล้างรถ (APM136)",
            "code": "APM136",
            "href": "/purchasing/apm136"
          },
          {
            "id": "purchasing-cat-1-item-10",
            "label": "อนุมัติวงเงินทำจ่าย",
            "fullLabel": "อนุมัติวงเงินทำจ่าย (APM170)",
            "code": "APM170",
            "href": "/purchasing/apm170",
            "hidden": true
          }
        ]
      },
      {
        "id": "purchasing-cat-3",
        "name": "รายงานตรวจสอบประจำวัน",
        "items": [
          {
            "id": "purchasing-cat-3-item-1",
            "label": "ใบสั่งซื้อวัตถุดิบประจำวัน",
            "fullLabel": "รายงาน ใบสั่งซื้อวัตถุดิบประจำวัน (PUR110C)",
            "code": "PUR110C",
            "href": "/purchasing/pur110c"
          },
          {
            "id": "purchasing-cat-3-item-2",
            "label": "การเคลื่อนไหวประจำวันระบบเจ้าหนี้",
            "fullLabel": "รายงาน การเคลื่อนไหวประจำวันระบบเจ้าหนี้ (PUR120C)",
            "code": "PUR120C",
            "href": "/purchasing/pur120c"
          },
          {
            "id": "purchasing-cat-3-item-3",
            "label": "ใบกำกับภาษีประจำวัน",
            "fullLabel": "รายงาน ใบกำกับภาษีประจำวัน (PUR130C)",
            "code": "PUR130C",
            "href": "/purchasing/pur130c",
            "subitems": [
              "- เรียงตามรหัสคลังสินค้า",
              "- เรียงตามรหัสเจ้าหนี้"
            ]
          },
          {
            "id": "purchasing-cat-3-item-4",
            "label": "ใบรับสินค้าประจำวัน",
            "fullLabel": "รายงาน ใบรับสินค้าประจำวัน (PUR140C)",
            "code": "PUR140C",
            "href": "/purchasing/pur140c",
            "subitems": [
              "- เรียงตามรหัสคลังสินค้า",
              "- เรียงตามรหัสเจ้าหนี้",
              "- รายงานสรุป"
            ]
          }
        ]
      },
      {
        "id": "purchasing-cat-4",
        "name": "รายงาน",
        "items": [
          {
            "id": "purchasing-cat-4-item-1",
            "label": "ใบสั่งซื้อคงค้าง",
            "fullLabel": "รายงานใบสั่งซื้อคงค้าง (PUR210C)",
            "code": "PUR210C",
            "href": "/purchasing/pur210c",
            "subitems": [
              "- เรียงตามเลขที่ใบสั่งซื้อ",
              "- เรียงตามรหัสเจ้าหนี้",
              "- เรียงตามรหัสงาน"
            ]
          },
          {
            "id": "purchasing-cat-4-item-2",
            "label": "การรับสินค้าตามใบสั่งซื้อ",
            "fullLabel": "รายงานการรับสินค้าตามใบสั่งซื้อ (PUR220C)",
            "code": "PUR220C",
            "href": "/purchasing/pur220c",
            "subitems": [
              "- เรียงตามเลขที่ใบสั่งซื้อ",
              "- เรียงตามรหัสเจ้าหนี้",
              "- เรียงตามรหัสงาน"
            ]
          },
          {
            "id": "purchasing-cat-4-item-3",
            "label": "ปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน",
            "fullLabel": "รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน (PUR230C)",
            "code": "PUR230C",
            "href": "/purchasing/pur230c"
          },
          {
            "id": "purchasing-cat-4-item-4",
            "label": "สอบถามข้อมูลระบบจัดซื้อ/รับสินค้า",
            "fullLabel": "สอบถามข้อมูลระบบจัดซื้อ/รับสินค้า (VTQ120C)",
            "code": "VTQ120C",
            "href": "/purchasing/vtq120c",
            "hidden": true
          }
        ]
      },
      {
        "id": "purchasing-cat-2",
        "name": "ประมวลผล",
        "items": [
          {
            "id": "purchasing-cat-2-item-1",
            "label": "ข้อมูลระบบวิเคราะห์จัดซื้อ",
            "fullLabel": "ข้อมูลระบบวิเคราะห์จัดซื้อ (APP110C)",
            "code": "APP110C",
            "href": "/purchasing/app110c"
          }
        ]
      }
    ]
  },
  {
    "number": 3,
    "id": "payment_disbursement",
    "name": "ระบบตั้งเบิกและจ่ายเงิน",
    "key": "disbursement",
    "iconName": "CreditCard",
    "href": "/disbursement",
    "categories": [
      {
        "id": "payment_disbursement-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "payment_disbursement-cat-1-item-1",
            "label": "ใบอนุมัติการจ่ายเงิน",
            "fullLabel": "ใบอนุมัติการจ่ายเงิน (APM260C)",
            "code": "APM260C",
            "href": "/disbursement/apm260c"
          },
          {
            "id": "payment_disbursement-cat-1-item-2",
            "label": "เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่",
            "fullLabel": "เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่ (APM180C)",
            "code": "APM180C",
            "href": "/disbursement/apm180c",
            "hidden": true
          },
          {
            "id": "payment_disbursement-cat-1-item-3",
            "label": "เอกสารใบอนุมัติจ่าย ที่ผ่านแล้ว",
            "fullLabel": "เอกสารใบอนุมัติจ่าย ที่ผ่านแล้ว (APM190C)",
            "code": "APM190C",
            "href": "/disbursement/apm190c",
            "hidden": true
          },
          {
            "id": "payment_disbursement-cat-1-item-4",
            "label": "เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคารแล้ว",
            "fullLabel": "เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคารแล้ว (APM195C)",
            "code": "APM195C",
            "href": "/disbursement/apm195c",
            "hidden": true
          },
          {
            "id": "payment_disbursement-cat-1-item-5",
            "label": "ใบจ่ายเงินผ่านใบอนุมัติ",
            "fullLabel": "ใบจ่ายเงินผ่านใบอนุมัติ (APM270C)",
            "code": "APM270C",
            "href": "/disbursement/apm270c"
          },
          {
            "id": "payment_disbursement-cat-1-item-6",
            "label": "ใบจ่ายเงินสด",
            "fullLabel": "ใบจ่ายเงินสด (APM210C)",
            "code": "APM210C",
            "href": "/disbursement/apm210c"
          },
          {
            "id": "payment_disbursement-cat-1-item-7",
            "label": "โอนเงินระหว่างธนาคาร",
            "fullLabel": "โอนเงินระหว่างธนาคาร (APM280C)",
            "code": "APM280C",
            "href": "/disbursement/apm280c",
            "hidden": true
          },
          {
            "id": "payment_disbursement-cat-1-item-8",
            "label": "ตัดเช็คที่ถึงกำหนด",
            "fullLabel": "ตัดเช็คที่ถึงกำหนด (APP210C)",
            "code": "APP210C",
            "href": "/disbursement/app210c"
          },
          {
            "id": "payment_disbursement-cat-1-item-9",
            "label": "ทำการเปลี่ยนหรือแลกเช็ค",
            "fullLabel": "ทำการเปลี่ยนหรือแลกเช็ค (APM240C)",
            "code": "APM240C",
            "href": "/disbursement/apm240c",
            "hidden": true
          }
        ]
      },
      {
        "id": "payment_disbursement-cat-2",
        "name": "รายงานตรวจสอบประจำวัน",
        "items": [
          {
            "id": "payment_disbursement-cat-2-item-1",
            "label": "ใบขออนุมัติจ่าย",
            "fullLabel": "รายงาน ใบขออนุมัติจ่าย (APR220C)",
            "code": "APR220C",
            "href": "/disbursement/apr220c"
          },
          {
            "id": "payment_disbursement-cat-2-item-2",
            "label": "ตรวจสอบเอกสารอ้างอิงประจำวัน",
            "fullLabel": "รายงาน ตรวจสอบเอกสารอ้างอิงประจำวัน (APR200C)",
            "code": "APR200C",
            "href": "/disbursement/apr200c",
            "hidden": true
          },
          {
            "id": "payment_disbursement-cat-2-item-3",
            "label": "ใบจ่ายเงิน",
            "fullLabel": "รายงาน ใบจ่ายเงิน (APR210C)",
            "code": "APR210C",
            "href": "/disbursement/apr210c"
          },
          {
            "id": "payment_disbursement-cat-2-item-4",
            "label": "ใบตัดเช็คถึงกำหนด",
            "fullLabel": "รายงาน ใบตัดเช็คถึงกำหนด (APR230C)",
            "code": "APR230C",
            "href": "/disbursement/apr230c"
          }
        ]
      }
    ]
  },
  {
    "number": 4,
    "id": "ap",
    "name": "ระบบเจ้าหนี้การค้า",
    "key": "ap",
    "iconName": "Users",
    "href": "/ap",
    "categories": [
      {
        "id": "ap-cat-1",
        "name": "รายงาน",
        "items": [
          {
            "id": "ap-cat-1-item-1",
            "label": "เจ้าหนี้คงค้าง",
            "fullLabel": "รายงานเจ้าหนี้คงค้าง (APR310C)",
            "code": "APR310C",
            "href": "/ap/apr310c",
            "subitems": [
              "เรียงตามวันที่ใบกำกับภาษี",
              "เรียงตามวันครบกำหนด",
              "เรียงตามรหัสเจ้าหนี้"
            ]
          },
          {
            "id": "ap-cat-1-item-2",
            "label": "เช็ดลงวันที่ล่วงหน้าคงค้าง",
            "fullLabel": "รายงานเช็ดลงวันที่ล่วงหน้าคงค้าง (APR320C)",
            "code": "APR320C",
            "href": "/ap/apr320c",
            "subitems": [
              "เรียงตามเลขที่เช็ด",
              "เรียงตามวันที่จ่าย",
              "เรียงตามวันครบกำหนด"
            ]
          },
          {
            "id": "ap-cat-1-item-3",
            "label": "วิเคราะห์อายุเจ้าหนี้",
            "fullLabel": "รายงานวิเคราะห์อายุเจ้าหนี้ (APR330C)",
            "code": "APR330C",
            "href": "/ap/apr330c"
          },
          {
            "id": "ap-cat-1-item-4",
            "label": "รายละเอียดวิเคราะห์อายุเจ้าหนี้",
            "fullLabel": "รายงานรายละเอียดวิเคราะห์อายุเจ้าหนี้ (APR340C)",
            "code": "APR340C",
            "href": "/ap/apr340c"
          },
          {
            "id": "ap-cat-1-item-5",
            "label": "ความเคลื่อนไหวเจ้าหนี้",
            "fullLabel": "รายงานความเคลื่อนไหวเจ้าหนี้ (APR350C)",
            "code": "APR350C",
            "href": "/ap/apr350c"
          },
          {
            "id": "ap-cat-1-item-6",
            "label": "สรุปเคลื่อนไหวเจ้าหนี้",
            "fullLabel": "รายงานสรุปเคลื่อนไหวเจ้าหนี้ (APR360C)",
            "code": "APR360C",
            "href": "/ap/apr360c"
          },
          {
            "id": "ap-cat-1-item-7",
            "label": "ใบอนุมัติคงค้าง",
            "fullLabel": "รายงานใบอนุมัติคงค้าง (APR380C)",
            "code": "APR380C",
            "href": "/ap/apr380c"
          },
          {
            "id": "ap-cat-1-item-8",
            "label": "ความเคลื่อนไหวใบอนุมัติ",
            "fullLabel": "รายงานความเคลื่อนไหวใบอนุมัติ (APR370C)",
            "code": "APR370C",
            "href": "/ap/apr370c"
          }
        ]
      },
      {
        "id": "ap-cat-2",
        "name": "สอบถามข้อมูล",
        "items": [
          {
            "id": "ap-cat-2-item-1",
            "label": "สอบถามข้อมูลระบบเจ้าหนี้",
            "fullLabel": "สอบถามข้อมูลระบบเจ้าหนี้ (APQ110C)",
            "code": "APQ110C",
            "href": "/ap/apq110c"
          }
        ]
      }
    ]
  },
  {
    "number": 5,
    "id": "purchase_analysis",
    "name": "ระบบวิเคราะห์จัดซื้อ",
    "key": "purchase-analysis",
    "iconName": "TrendingUp",
    "href": "/purchase-analysis",
    "categories": [
      {
        "id": "purchase_analysis-cat-1",
        "name": "รายงาน",
        "items": [
          {
            "id": "purchase_analysis-cat-1-item-1",
            "label": "การรับสินค้ารายวัน",
            "fullLabel": "รายงานการรับสินค้ารายวัน (PAR110C)",
            "code": "PAR110C",
            "href": "/purchase-analysis/par110c",
            "subitems": [
              "- เรียงตามรหัสสินค้า",
              "- เรียงตามวันรับสินค้า",
              "- เรียงตามรหัสงาน"
            ]
          },
          {
            "id": "purchase_analysis-cat-1-item-2",
            "label": "ยอดรับสินค้าต่อเดือน/ปี ตามรหัสเจ้าหนี้",
            "fullLabel": "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสเจ้าหนี้ (PAR120C)",
            "code": "PAR120C",
            "href": "/purchase-analysis/par120c"
          },
          {
            "id": "purchase_analysis-cat-1-item-3",
            "label": "ยอดรับสินค้าต่อเดือน/ปี ตามรหัสสินค้า",
            "fullLabel": "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสสินค้า (PAR130C)",
            "code": "PAR130C",
            "href": "/purchase-analysis/par130c"
          },
          {
            "id": "purchase_analysis-cat-1-item-4",
            "label": "ยอดรับสินค้าต่อปี ภายใต้รหัสเจ้าหนี้และรหัสสินค้า",
            "fullLabel": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสเจ้าหนี้และรหัสสินค้า (PAR140C)",
            "code": "PAR140C",
            "href": "/purchase-analysis/par140c"
          },
          {
            "id": "purchase_analysis-cat-1-item-5",
            "label": "ยอดรับสินค้าต่อปี ภายใต้รหัสสินค้า",
            "fullLabel": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสสินค้า (PAR150C)",
            "code": "PAR150C",
            "href": "/purchase-analysis/par150c"
          },
          {
            "id": "purchase_analysis-cat-1-item-6",
            "label": "ยอดรับสินค้าต่อปี ภายใต้รหัสงาน",
            "fullLabel": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสงาน (PAR160C)",
            "code": "PAR160C",
            "href": "/purchase-analysis/par160c"
          },
          {
            "id": "purchase_analysis-cat-1-item-7",
            "label": "วิเคราะห์อันดับยอดรับสินค้า",
            "fullLabel": "รายงานวิเคราะห์อันดับยอดรับสินค้า (PAR170C)",
            "code": "PAR170C",
            "href": "/purchase-analysis/par170c",
            "subitems": [
              "- เรียงตามรหัสเจ้าหนี้",
              "- เรียงตามรหัสสินค้า",
              "- เรียงตามรหัสงาน"
            ]
          },
          {
            "id": "purchase_analysis-cat-1-item-8",
            "label": "ประวัติการส่งสินค้า เทียบจากวันสั่ง",
            "fullLabel": "รายงานประวัติการส่งสินค้า เทียบจากวันสั่ง (PAR180C)",
            "code": "PAR180C",
            "href": "/purchase-analysis/par180c"
          },
          {
            "id": "purchase_analysis-cat-1-item-9",
            "label": "ประวัติการส่งคืนสินค้า",
            "fullLabel": "รายงานประวัติการส่งคืนสินค้า (PAR190C)",
            "code": "PAR190C",
            "href": "/purchase-analysis/par190c"
          }
        ]
      },
      {
        "id": "purchase_analysis-cat-2",
        "name": "สอบถามข้อมูล",
        "items": [
          {
            "id": "purchase_analysis-cat-2-item-1",
            "label": "สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า",
            "fullLabel": "สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า (PAQ110C)",
            "code": "PAQ110C",
            "href": "/purchase-analysis/paq110c"
          }
        ]
      }
    ]
  },
  {
    "number": 6,
    "id": "inventory",
    "name": "ระบบสินค้าคงคลัง",
    "key": "inventory",
    "iconName": "Package",
    "href": "/inventory",
    "categories": [
      {
        "id": "inventory-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "inventory-cat-1-item-1",
            "label": "รับเข้าอู่ต่อเติม",
            "fullLabel": "บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม (ICM210C)",
            "code": "ICM210C",
            "href": "/inventory/icm210c"
          },
          {
            "id": "inventory-cat-1-item-2",
            "label": "โอนออกอู่ต่อเติม",
            "fullLabel": "บันทึก/แก้ไข โอนรถออกจากอู่ต่อเติม (ICM220C)",
            "code": "ICM220C",
            "href": "/inventory/icm220c"
          },
          {
            "id": "inventory-cat-1-item-3",
            "label": "รับจากอู่ต่อเติม",
            "fullLabel": "บันทึก/แก้ไข รับรถจากอู่ต่อเติม (ICM230C)",
            "code": "ICM230C",
            "href": "/inventory/icm230c"
          },
          {
            "id": "inventory-cat-1-item-4",
            "label": "รับจากบริษัทขนส่ง",
            "fullLabel": "ขั้นตอนรับรถจากบริษัทขนส่ง ลงโกดังบริษัท (ICM270C)",
            "code": "ICM270C",
            "href": "/inventory/icm270c"
          },
          {
            "id": "inventory-cat-1-item-5",
            "label": "โอนออกระหว่างสาขา",
            "fullLabel": "ขั้นตอนการโอนออกสินค้า ระหว่างสาขา (ICM250C)",
            "code": "ICM250C",
            "href": "/inventory/icm250c"
          },
          {
            "id": "inventory-cat-1-item-6",
            "label": "โอนรับระหว่างสาขา",
            "fullLabel": "ขั้นตอนการโอนรับสินค้า ระหว่างสาขา (ICM260C)",
            "code": "ICM260C",
            "href": "/inventory/icm260c"
          },
          {
            "id": "inventory-cat-1-item-7",
            "label": "รับ/เบิก/โอน เข้าคลัง",
            "fullLabel": "ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง (ICM110C)",
            "code": "ICM110C",
            "href": "/inventory/icm110c"
          },
          {
            "id": "inventory-cat-1-item-8",
            "label": "พิมพ์แบบฟอร์มเอกสาร",
            "fullLabel": "พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า (ICR110C)",
            "code": "ICR110C",
            "href": "/inventory/icr110c"
          }
        ]
      },
      {
        "id": "inventory-cat-2",
        "name": "รายงานตรวจสอบประจำวัน",
        "items": [
          {
            "id": "inventory-cat-2-item-1",
            "label": "การเคลื่อนไหวประจำวัน",
            "fullLabel": "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า (ICR130C)",
            "code": "ICR130C",
            "href": "/inventory/icr130c"
          },
          {
            "id": "inventory-cat-2-item-2",
            "label": "เปรียบเทียบแฟ้มต่างๆ",
            "fullLabel": "รายงาน ค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (ICR120C)",
            "code": "ICR120C",
            "href": "/inventory/icr120c"
          }
        ]
      },
      {
        "id": "inventory-cat-3",
        "name": "รายงาน",
        "items": [
          {
            "id": "inventory-cat-3-item-1",
            "label": "สินค้าคงเหลือ",
            "fullLabel": "รายงานสินค้าคงเหลือ (ICR210C)",
            "code": "ICR210C",
            "href": "/inventory/icr210c",
            "subitems": [
              "- เรียงตามรหัสสินค้า",
              "- เรียงตามคลังสินค้า",
              "- เรียงตามรหัสงาน",
              "- เรียงตามสินค้า / ล๊อต",
              "- เรียงตามคลัง / ล๊อต",
              "- เรียงตามงาน  / ล๊อต"
            ]
          },
          {
            "id": "inventory-cat-3-item-2",
            "label": "เคลื่อนไหวประจำเดือน",
            "fullLabel": "รายงานความเคลื่อนไหวสินค้าประจำเดือน (ICR230C)",
            "code": "ICR230C",
            "href": "/inventory/icr230c",
            "subitems": [
              "- เรียงตามรหัสสินค้า",
              "- เรียงตามรหัสสินค้า / ล๊อต"
            ]
          },
          {
            "id": "inventory-cat-3-item-3",
            "label": "สรุปเคลื่อนไหวประจำเดือน",
            "fullLabel": "รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน (ICR220C)",
            "code": "ICR220C",
            "href": "/inventory/icr220c",
            "subitems": [
              "- เรียงตามรหัสสินค้า",
              "- เรียงตามคลังสินค้า"
            ]
          },
          {
            "id": "inventory-cat-3-item-4",
            "label": "เบิกวัตถุดิบ/ตัวถัง",
            "fullLabel": "รายงานการเบิกใช้วัตถุดิบภายใต้รหัสงาน (ICR240C)",
            "code": "ICR240C",
            "href": "/inventory/icr240c"
          },
          {
            "id": "inventory-cat-3-item-5",
            "label": "วิเคราะห์อายุสินค้า",
            "fullLabel": "รายงานวิเคราะห์อายุสินค้าคงคลัง (ICR250C)",
            "code": "ICR250C",
            "href": "/inventory/icr250c",
            "subitems": [
              "- สรุปความเคลื่อนไหว",
              "- รายละเอียดตามล็อต"
            ]
          },
          {
            "id": "inventory-cat-3-item-6",
            "label": "คงเหลือปลายงวดต่อปี",
            "fullLabel": "รายงานสินค้าคงเหลือปลายงวดต่อปี (ICR260C)",
            "code": "ICR260C",
            "href": "/inventory/icr260c"
          },
          {
            "id": "inventory-cat-3-item-7",
            "label": "ยอดรับและเบิกประจำปี",
            "fullLabel": "รายงานยอดรับและเบิกวัตถุดิบประจำเดือน (ICR270C)",
            "code": "ICR270C",
            "href": "/inventory/icr270c"
          }
        ]
      },
      {
        "id": "inventory-cat-4",
        "name": "สอบถามข้อมูล",
        "items": [
          {
            "id": "inventory-cat-4-item-1",
            "label": "สอบถามข้อมูลระบบสินค้าคงคลัง",
            "fullLabel": "สอบถามข้อมูลระบบสินค้าคงคลัง (ICQ110C)",
            "code": "ICQ110C",
            "href": "/inventory/icq110c"
          }
        ]
      },
      {
        "id": "inventory-cat-5",
        "name": "การปิดสิ้นเดือน",
        "items": [
          {
            "id": "inventory-cat-5-item-1",
            "label": "ปิดสิ้นเดือนและยกยอดสินค้าคงคลัง",
            "fullLabel": "ปิดสิ้นเดือนและยกยอดสินค้าคงคลัง (ICP120C)",
            "code": "ICP120C",
            "href": "/inventory/icp120c"
          }
        ]
      }
    ]
  },
  {
    "number": 7,
    "id": "car_sales",
    "name": "ระบบขายรถยนต์",
    "key": "car-sales",
    "iconName": "Car",
    "href": "/car-sales",
    "categories": [
      {
        "id": "car_sales-cat-1",
        "name": "กำหนดค่าเริ่มต้น",
        "items": [
          {
            "id": "car_sales-cat-1-item-1",
            "group": "บันทึกข้อมูล",
            "label": "ประวัติลูกค้า",
            "fullLabel": "บันทึก/แก้ไข ประวัติลูกค้า (CRM110C)",
            "code": "CRM110C",
            "href": "/car-sales/crm110c"
          },
          {
            "id": "car_sales-cat-1-item-2",
            "group": "บันทึกข้อมูล",
            "label": "ประวัติผู้กู้ร่วม",
            "fullLabel": "บันทึก/แก้ไข ประวัติผู้กู้ร่วม (CRM120C)",
            "code": "CRM120C",
            "href": "/car-sales/crm120c"
          },
          {
            "id": "car_sales-cat-1-item-3",
            "group": "บันทึกข้อมูล",
            "label": "จัดของแถมตามรุ่นรถ",
            "fullLabel": "บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์ (CRM130C)",
            "code": "CRM130C",
            "href": "/car-sales/crm130c"
          },
          {
            "id": "car_sales-cat-1-item-4",
            "group": "รายงาน",
            "label": "ประวัติลูกค้า",
            "fullLabel": "รายงาน รายละเอียดประวัติลูกค้า (CRR110C)",
            "code": "CRR110C",
            "href": "/car-sales/crr110c"
          },
          {
            "id": "car_sales-cat-1-item-5",
            "group": "รายงาน",
            "label": "ประวัติผู้กู้ร่วม",
            "fullLabel": "รายงาน รายละเอียดประวัติผู้กู้ร่วม (CRR120C)",
            "code": "CRR120C",
            "href": "/car-sales/crr120c"
          },
          {
            "id": "car_sales-cat-1-item-6",
            "group": "รายงาน",
            "label": "รายงานสถานะประเภทลูกค้า",
            "fullLabel": "รายงาน สถานะลูกค้า แยกตามประเภท (CRR130C)",
            "code": "CRR130C",
            "href": "/car-sales/crr130c"
          }
        ]
      },
      {
        "id": "car_sales-cat-2",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "car_sales-cat-2-item-1",
            "label": "ใบขอซื้อรถยนต์",
            "fullLabel": "บันทึก/แก้ไข ใบขอซื้อรถยนต์ (CRM210C)",
            "code": "CRM210C",
            "href": "/car-sales/crm210c"
          },
          {
            "id": "car_sales-cat-2-item-2",
            "label": "ติดตั้ง/สั่งซื้ออุปกรณ์ตกแต่ง",
            "fullLabel": "บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง (CRM250C)",
            "code": "CRM250C",
            "href": "/car-sales/crm250c"
          },
          {
            "id": "car_sales-cat-2-item-3",
            "label": "อนุมัติติดตั้งอุปกรณ์ตกแต่ง",
            "fullLabel": "บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง (CRM260C)",
            "code": "CRM260C",
            "href": "/car-sales/crm260c"
          },
          {
            "id": "car_sales-cat-2-item-4",
            "label": "เงินรับแทนล่วงหน้า",
            "fullLabel": "บันทึก/แก้ไข เงินรับแทนล่วงหน้า (CRM220C)",
            "code": "CRM220C",
            "href": "/car-sales/crm220c"
          },
          {
            "id": "car_sales-cat-2-item-5",
            "label": "การอนุมัติขายรถยนต์",
            "fullLabel": "บันทึก การอนุมัติขายรถยนต์ (CRM230C)",
            "code": "CRM230C",
            "href": "/car-sales/crm230c"
          },
          {
            "id": "car_sales-cat-2-item-6",
            "label": "รับเงินอื่นๆ",
            "fullLabel": "บันทึก/แก้ไข รับเงินอื่นๆ (CRM280C)",
            "code": "CRM280C",
            "href": "/car-sales/crm280c"
          },
          {
            "id": "car_sales-cat-2-item-7",
            "label": "ตัดคูปองน้ำมัน",
            "fullLabel": "บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์ (CRM200C)",
            "code": "CRM200C",
            "href": "/car-sales/crm200c"
          },
          {
            "id": "car_sales-cat-2-item-8",
            "label": "ขายรถยนต์ไม่ผ่านเงื่อนไข",
            "fullLabel": "บันทึก การปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข (CRM290C)",
            "code": "CRM290C",
            "href": "/car-sales/crm290c"
          }
        ]
      },
      {
        "id": "car_sales-cat-3",
        "name": "รายงานตรวจสอบประจำวัน",
        "items": [
          {
            "id": "car_sales-cat-3-item-1",
            "label": "ใบขอซื้อรถยนต์",
            "fullLabel": "รายงานใบขอซื้อรถยนต์ประจำวัน (CRR210C)",
            "code": "CRR210C",
            "href": "/car-sales/crr210c"
          },
          {
            "id": "car_sales-cat-3-item-2",
            "label": "การรับ/ยกเลิก เงินมัดจำ",
            "fullLabel": "รายงานการรับ/ยกเลิก เงินมัดจำประจำวัน (CRR220C)",
            "code": "CRR220C",
            "href": "/car-sales/crr220c"
          },
          {
            "id": "car_sales-cat-3-item-3",
            "label": "การอนุมัติขายรถยนต์",
            "fullLabel": "รายงานการอนุมัติขายรถยนต์ประจำวัน (CRR240C)",
            "code": "CRR240C",
            "href": "/car-sales/crr240c"
          },
          {
            "id": "car_sales-cat-3-item-4",
            "label": "ใบกำกับ ศูนย์บริการ",
            "fullLabel": "รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน (CRR310C)",
            "code": "CRR310C",
            "href": "/car-sales/crr310c"
          }
        ]
      },
      {
        "id": "car_sales-cat-4",
        "name": "รายงาน",
        "items": [
          {
            "id": "car_sales-cat-4-item-1",
            "label": "ใบขอซื้อรถยนต์คงค้าง",
            "fullLabel": "รายงานใบขอซื้อรถยนต์คงค้าง (CRR250C)",
            "code": "CRR250C",
            "href": "/car-sales/crr250c"
          },
          {
            "id": "car_sales-cat-4-item-2",
            "label": "เคลื่อนไหวใบคำขอซื้อรถ",
            "fullLabel": "รายงานการเคลื่อนไหวใบขอซื้อรถยนต์ (CRR260C)",
            "code": "CRR260C",
            "href": "/car-sales/crr260c"
          },
          {
            "id": "car_sales-cat-4-item-3",
            "label": "ค่าคอมมิสชั่น พนักงานขาย",
            "fullLabel": "รายงานค่าคอมมิสชั่น ตามพนักงานขาย (CRR270C)",
            "code": "CRR270C",
            "href": "/car-sales/crr270c"
          },
          {
            "id": "car_sales-cat-4-item-4",
            "label": "สถานะรถยนต์(ผังบ/ช)",
            "fullLabel": "รายงานตรวจสอบบันทึกการขายรถยนต์ (CRR290C)",
            "code": "CRR290C",
            "href": "/car-sales/crr290c"
          },
          {
            "id": "car_sales-cat-4-item-5",
            "label": "สถานะแคมเปญคงค้าง",
            "fullLabel": "รายงานสถานะแคมเปญคงค้าง (CRR200C)",
            "code": "CRR200C",
            "href": "/car-sales/crr200c"
          },
          {
            "id": "car_sales-cat-4-item-6",
            "label": "ของแถมจากศูนย์บริการ",
            "fullLabel": "รายงานของแถมจากศูนย์บริการ (CRR330C)",
            "code": "CRR330C",
            "href": "/car-sales/crr330c"
          },
          {
            "id": "car_sales-cat-4-item-7",
            "group": "สถานะใบรับเงินล่วงหน้า",
            "label": "ก่อนอนุมัติขาย",
            "fullLabel": "รายงานสถานะใบรับเงินล่วงหน้า ก่อนอนุมัติขาย (CRR280C)",
            "code": "CRR280C",
            "href": "/car-sales/crr280c"
          },
          {
            "id": "car_sales-cat-4-item-8",
            "group": "สถานะใบรับเงินล่วงหน้า",
            "label": "หลังอนุมัติขาย",
            "fullLabel": "รายงานสถานะใบรับเงินล่วงหน้า หลังอนุมัติขาย (CRR281C)",
            "code": "CRR281C",
            "href": "/car-sales/crr281c"
          }
        ]
      }
    ]
  },
  {
    "number": 8,
    "id": "general_sales",
    "name": "ระบบขายสินค้าทั่วไป",
    "key": "general-sales",
    "iconName": "ShoppingBag",
    "href": "/general-sales",
    "categories": [
      {
        "id": "general_sales-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "general_sales-cat-1-item-1",
            "label": "ใบคำสั่งซื้อลูกค้า",
            "fullLabel": "เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า (ARM110C)",
            "code": "ARM110C",
            "href": "/general-sales/arm110c"
          },
          {
            "id": "general_sales-cat-1-item-2",
            "label": "อนุมัติ/ยกเลิกคำสั่งซื้อ",
            "fullLabel": "อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า (ARM120C)",
            "code": "ARM120C",
            "href": "/general-sales/arm120c"
          },
          {
            "id": "general_sales-cat-1-item-3",
            "label": "ใบส่งสินค้าผ่านใบสั่งขาย",
            "fullLabel": "ใบส่งสินค้าผ่านใบสั่งขาย",
            "code": "ARM130C",
            "href": "/general-sales/arm130c"
          },
          {
            "id": "general_sales-cat-1-item-4",
            "label": "ใบส่งสินค้าไม่ผ่านใบสั่งขาย",
            "fullLabel": "ใบส่งสินค้าไม่ผ่านใบสั่งขาย",
            "code": "ARM140C",
            "href": "/general-sales/arm140c"
          },
          {
            "id": "general_sales-cat-1-item-5",
            "label": "ใบลดหนี้/เพิ่มหนี้",
            "fullLabel": "เปิดใบรับคืน/ส่งคืนสินค้า อ้างถึงเลขที่ใบกำกับภาษี (ARM150C)",
            "code": "ARM150C",
            "href": "/general-sales/arm150c"
          }
        ]
      },
      {
        "id": "general_sales-cat-3",
        "name": "รายงานตรวจสอบประจำวัน",
        "items": [
          {
            "id": "general_sales-cat-3-item-1",
            "label": "ใบคำสั่งซื้อจากลูกค้า",
            "fullLabel": "รายงาน ตรวจสอบใบคำสั่งซื้อจากลูกค้าประจำวัน (BIL120C)",
            "code": "BIL120C",
            "href": "/general-sales/bil120c"
          },
          {
            "id": "general_sales-cat-3-item-2",
            "label": "อนุมัติใบคำสั่งซื้อ",
            "fullLabel": "รายงาน ตรวจสอบการอนุมัติใบคำสั่งซื้อจากลูกค้า (BIL130C)",
            "code": "BIL130C",
            "href": "/general-sales/bil130c"
          },
          {
            "id": "general_sales-cat-3-item-3",
            "label": "ใบส่งสินค้า/ใบกำกับ",
            "fullLabel": "รายงาน ตรวจสอบใบส่งสินค้าประจำวัน ภายใต้ลูกหนี้ (BIL140C)",
            "code": "BIL140C",
            "href": "/general-sales/bil140c",
            "subitems": [
              "- เรียงตามวันที่ใบส่งสินค้า",
              "- เรียงตามวันที่ถึงกำหนดส่ง",
              "- เรียงตามรหัสลูกค้า"
            ]
          }
        ]
      },
      {
        "id": "general_sales-cat-4",
        "name": "รายงาน",
        "items": [
          {
            "id": "general_sales-cat-4-item-1",
            "label": "ใบคำสั่งซื้อจากลูกค้าคงค้าง",
            "fullLabel": "รายงานใบคำสั่งซื้อจากลูกค้าคงค้าง (BLR210C)",
            "code": "BLR210C",
            "href": "/general-sales/blr210c",
            "subitems": [
              "- เรียงตามเลขที่ใบคำสั่งซื้อ",
              "- เรียงตามรหัสลูกค้า",
              "- เรียงตามรหัสงาน"
            ]
          },
          {
            "id": "general_sales-cat-4-item-2",
            "label": "การส่งของตามใบคำสั่งซื้อ",
            "fullLabel": "รายงานการส่งของตามใบคำสั่งซื้อจากลูกค้า (BLR220C)",
            "code": "BLR220C",
            "href": "/general-sales/blr220c",
            "subitems": [
              "- เรียงตามเลขที่ใบคำสั่งซื้อ",
              "- เรียงตามรหัสลูกค้า",
              "- เรียงตามรหัสงาน"
            ]
          },
          {
            "id": "general_sales-cat-4-item-3",
            "label": "ผลกำไรขาดทุน",
            "fullLabel": "รายงานแสดงผลกำไรขาดทุนตามรหัสงาน (BLR260C)",
            "code": "BLR260C",
            "href": "/general-sales/blr260c"
          }
        ]
      },
      {
        "id": "general_sales-cat-2",
        "name": "ประมวลผล",
        "items": [
          {
            "id": "general_sales-cat-2-item-1",
            "label": "รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย",
            "fullLabel": "รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย",
            "code": "ARP110C",
            "href": "/general-sales/arp110c"
          }
        ]
      }
    ]
  },
  {
    "number": 9,
    "id": "receipts",
    "name": "ระบบรับเงิน",
    "key": "receipts",
    "iconName": "Receipt",
    "href": "/receipts",
    "categories": [
      {
        "id": "receipts-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "receipts-cat-1-item-1",
            "label": "ใบวางบิล",
            "fullLabel": "ใบวางบิล (ARM200C)",
            "code": "ARM200C",
            "href": "/receipts/arm200c"
          },
          {
            "id": "receipts-cat-1-item-2",
            "label": "ใบเสร็จรับเงิน",
            "fullLabel": "ใบเสร็จรับเงิน (ARM210C)",
            "code": "ARM210C",
            "href": "/receipts/arm210c"
          },
          {
            "id": "receipts-cat-1-item-3",
            "label": "ฝากเช็คเข้าบัญชี",
            "fullLabel": "ฝากเช็คเข้าบัญชี (ARM220C)",
            "code": "ARM220C",
            "href": "/receipts/arm220c"
          },
          {
            "id": "receipts-cat-1-item-4",
            "label": "ผ่านเครดิตโน๊ตล่วงหน้า",
            "fullLabel": "ผ่านเครดิตโน๊ตล่วงหน้า (ARM230C)",
            "code": "ARM230C",
            "href": "/receipts/arm230c"
          },
          {
            "id": "receipts-cat-1-item-5",
            "label": "แลกเช็ค",
            "fullLabel": "แลกเช็ค (ARM240C)",
            "code": "ARM240C",
            "href": "/receipts/arm240c"
          }
        ]
      },
      {
        "id": "receipts-cat-2",
        "name": "รายงานตรวจสอบประจำวัน",
        "items": [
          {
            "id": "receipts-cat-2-item-1",
            "label": "ตรวจสอบใบวางบิลประจำวัน",
            "fullLabel": "รายงานตรวจสอบใบวางบิลประจำวัน (ARR210C)",
            "code": "ARR210C",
            "href": "/receipts/arr210c"
          },
          {
            "id": "receipts-cat-2-item-2",
            "label": "ตรวจสอบใบรับเงินประจำวัน",
            "fullLabel": "รายงานตรวจสอบใบรับเงินประจำวัน (ARR230C)",
            "code": "ARR230C",
            "href": "/receipts/arr230c"
          }
        ]
      }
    ]
  },
  {
    "number": 10,
    "id": "registration",
    "name": "ระบบทะเบียน",
    "key": "registration",
    "iconName": "FileCheck2",
    "href": "/registration",
    "categories": [
      {
        "id": "registration-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "registration-cat-1-item-1",
            "label": "ปรับปรุงรหัสเริ่มต้นของระบบ",
            "fullLabel": "ปรับปรุงรหัสเริ่มต้นของระบบ (RGM110C)",
            "code": "RGM110C",
            "href": "/registration/rgm110c"
          },
          {
            "id": "registration-cat-1-item-2",
            "label": "รายงาน รหัสเริ่มต้นของระบบ",
            "fullLabel": "รายงาน รหัสเริ่มต้นของระบบ (RGR110C)",
            "code": "RGR110C",
            "href": "/registration/rgr110c"
          },
          {
            "id": "registration-cat-1-item-3",
            "label": "บันทึก/แก้ไข เงินรับแทนทะเบียน",
            "fullLabel": "บันทึก/แก้ไข เงินรับแทนทะเบียน (RGM260C)",
            "code": "RGM260C",
            "href": "/registration/rgm260c"
          },
          {
            "id": "registration-cat-1-item-3b",
            "label": "บันทึก เบิกเงินทดรองจ่าย",
            "fullLabel": "บันทึก เบิกเงินทดรองจ่าย (RGM210C)",
            "code": "RGM210C",
            "href": "/registration/rgm210c"
          },
          {
            "id": "registration-cat-1-item-4",
            "label": "บันทึก/แก้ไข เคลียร์เงินทะเบียน",
            "fullLabel": "บันทึก/แก้ไข เคลียร์เงินทะเบียน (RGM220C)",
            "code": "RGM220C",
            "href": "/registration/rgm220c"
          },
          {
            "id": "registration-cat-1-item-4b",
            "label": "ยกเลิก เบิกเงินทดรองจ่าย",
            "fullLabel": "ยกเลิก เบิกเงินทดรองจ่าย (RGM280C)",
            "code": "RGM280C",
            "href": "/registration/rgm280c"
          },
          {
            "id": "registration-cat-1-item-5",
            "label": "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค",
            "fullLabel": "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค (RGM270C)",
            "code": "RGM270C",
            "href": "/registration/rgm270c"
          }
        ]
      },
      {
        "id": "registration-cat-inquiry",
        "name": "สอบถามข้อมูล",
        "items": [
          {
            "id": "registration-cat-inquiry-item-1",
            "label": "สอบถามข้อมูลสถานะงานจดทะเบียน",
            "fullLabel": "สอบถามข้อมูลสถานะงานจดทะเบียน (RGQ110C)",
            "code": "RGQ110C",
            "href": "/registration/rgq110c"
          }
        ]
      },
      {
        "id": "registration-cat-2",
        "name": "รายงาน",
        "items": [
          {
            "id": "registration-cat-2-item-1",
            "label": "ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย",
            "fullLabel": "รายงาน ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย (RGR310C)",
            "code": "RGR310C",
            "href": "/registration/rgr310c"
          },
          {
            "id": "registration-cat-2-item-2",
            "label": "สถานะค่าจดทะเบียน",
            "fullLabel": "รายงาน สถานะค่าจดทะเบียน   (RGR320C)",
            "code": "RGR320C",
            "href": "/registration/rgr320c"
          },
          {
            "id": "registration-cat-2-item-3",
            "label": "เคลื่อนไหวจดทะเบียน",
            "fullLabel": "รายงาน เคลื่อนไหวจดทะเบียน   (RGR330C)",
            "code": "RGR330C",
            "href": "/registration/rgr330c"
          },
          {
            "id": "registration-cat-2-item-4",
            "label": "การจดทะเบียน ประจำเดือน",
            "fullLabel": "รายงาน การจดทะเบียน ประจำเดือน  (RGR340C)",
            "code": "RGR340C",
            "href": "/registration/rgr340c"
          }
        ]
      }
    ]
  },
  {
    "number": 11,
    "id": "red_plates",
    "name": "ระบบป้ายแดง",
    "key": "red-plates",
    "iconName": "Tag",
    "href": "/red-plates",
    "categories": [
      {
        "id": "red_plates-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "red_plates-cat-1-item-1",
            "label": "กำหนดค่าเริ่มต้น",
            "fullLabel": "กำหนดค่าเริ่มต้น (RPM110C)",
            "code": "RPM110C",
            "href": "/red-plates/rpm110c"
          },
          {
            "id": "red_plates-cat-1-item-2",
            "label": "บันทึก/แก้ไข รับเงินมัดจำป้ายแดง",
            "fullLabel": "บันทึก/แก้ไข รับเงินมัดจำป้ายแดง (RPM210C)",
            "code": "RPM210C",
            "href": "/red-plates/rpm210c"
          },
          {
            "id": "red_plates-cat-1-item-3",
            "label": "บันทึก/แก้ไข เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง",
            "fullLabel": "บันทึก/แก้ไข เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง (RPM220C)",
            "code": "RPM220C",
            "href": "/red-plates/rpm220c"
          },
          {
            "id": "red_plates-cat-1-item-4",
            "label": "บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง",
            "fullLabel": "บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง (RPM230C)",
            "code": "RPM230C",
            "href": "/red-plates/rpm230c"
          },
          {
            "id": "red_plates-cat-1-item-5",
            "label": "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค",
            "fullLabel": "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค (RPM240C)",
            "code": "RPM240C",
            "href": "/red-plates/rpm240c"
          }
        ]
      },
      {
        "id": "red_plates-cat-2",
        "name": "รายงาน",
        "items": [
          {
            "id": "red_plates-cat-2-item-1",
            "label": "ทะเบียนป้ายแดงคงเหลือ",
            "fullLabel": "รายงาน ทะเบียนป้ายแดงคงเหลือ  (RPR310C)",
            "code": "RPR310C",
            "href": "/red-plates/rpr310c"
          },
          {
            "id": "red_plates-cat-2-item-2",
            "label": "ประวัติการใช้งาน ทะเบียนป้ายแดง",
            "fullLabel": "รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง (RPR320C)",
            "code": "RPR320C",
            "href": "/red-plates/rpr320c"
          },
          {
            "id": "red_plates-cat-2-item-3",
            "label": "เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย",
            "fullLabel": "รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย (RPR330C)",
            "code": "RPR330C",
            "href": "/red-plates/rpr330c"
          },
          {
            "id": "red_plates-cat-2-item-4",
            "label": "สถานะใบรับเงินมัดจำป้ายแดง",
            "fullLabel": "รายงาน สถานะใบรับเงินมัดจำป้ายแดง (RPR340C)",
            "code": "RPR340C",
            "href": "/red-plates/rpr340c"
          },
          {
            "id": "red_plates-cat-2-item-5",
            "label": "เคลื่อนไหวเงินมัดจำป้ายแดง",
            "fullLabel": "รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง  (RPR350C)",
            "code": "RPR350C",
            "href": "/red-plates/rpr350c"
          },
          {
            "id": "red_plates-cat-2-item-6",
            "label": "การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร",
            "fullLabel": "รายงาน การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร (RPR370C)",
            "code": "RPR370C",
            "href": "/red-plates/rpr370c"
          }
        ]
      }
    ]
  },
  {
    "number": 12,
    "id": "ar",
    "name": "ระบบลูกหนี้การค้า",
    "key": "ar",
    "iconName": "UserCheck",
    "href": "/ar",
    "categories": [
      {
        "id": "ar-cat-1",
        "name": "รายงาน",
        "items": [
          {
            "id": "ar-cat-1-item-1",
            "label": "ลูกหนี้คงค้าง",
            "fullLabel": "รายงานลูกหนี้คงค้าง (ARR310C)",
            "code": "ARR310C",
            "href": "/ar/arr310c",
            "subitems": [
              "เรียงตามวันที่ใบกำกับภาษี",
              "เรียงตามวันครบกำหนด",
              "เรียงตามรหัสลูกหนี้"
            ]
          },
          {
            "id": "ar-cat-1-item-2",
            "label": "ทะเบียนเช็ค",
            "fullLabel": "รายงานทะเบียนเช็ค (ARR320C)",
            "code": "ARR320C",
            "href": "/ar/arr320c",
            "subitems": [
              "เรียงตามเลขที่เช็ค",
              "เรียงตามวันที่รับ",
              "เรียงตามวันครบกำหนด"
            ]
          },
          {
            "id": "ar-cat-1-item-3",
            "label": "ความเคลื่อนไหวลูกหนี้",
            "fullLabel": "รายงานความเคลื่อนไหวลูกหนี้ (ARR350C)",
            "code": "ARR350C",
            "href": "/ar/arr350c"
          },
          {
            "id": "ar-cat-1-item-4",
            "label": "สรุปความเคลื่อนไหวลูกหนี้",
            "fullLabel": "รายงานสรุปความเคลื่อนไหวลูกหนี้ (ARR360C)",
            "code": "ARR360C",
            "href": "/ar/arr360c"
          },
          {
            "id": "ar-cat-1-item-5",
            "label": "วิเคราะห์อายุลูกหนี้",
            "fullLabel": "รายงานวิเคราะห์อายุลูกหนี้ (ARR330C)",
            "code": "ARR330C",
            "href": "/ar/arr330c"
          },
          {
            "id": "ar-cat-1-item-6",
            "label": "แสดงรายละเอียดวิเคราะห์อายุลูกหนี้",
            "fullLabel": "รายงานแสดงรายละเอียดวิเคราะห์อายุลูกหนี้ (ARR340C)",
            "code": "ARR340C",
            "href": "/ar/arr340c"
          }
        ]
      },
      {
        "id": "ar-cat-2",
        "name": "สอบถามข้อมูล",
        "items": [
          {
            "id": "ar-cat-2-item-1",
            "label": "สอบถามข้อมูลระบบลูกหนี้",
            "fullLabel": "สอบถามข้อมูลระบบลูกหนี้ (ARQ110C)",
            "code": "ARQ110C",
            "href": "/ar/arq110c"
          }
        ]
      }
    ]
  },
  {
    "number": 13,
    "id": "sales_analysis",
    "name": "ระบบวิเคราะห์ขาย",
    "key": "sales-analysis",
    "iconName": "BarChart2",
    "href": "/sales-analysis",
    "categories": [
      {
        "id": "sales_analysis-cat-1",
        "name": "รายงาน",
        "items": [
          {
            "id": "sales_analysis-cat-1-item-1",
            "label": "การขายสินค้ารายวัน",
            "fullLabel": "รายงานการขายสินค้ารายวัน (SAR110C)",
            "code": "SAR110C",
            "href": "/sales-analysis/sar110c",
            "subitems": [
              "เรียงตามรหัสสินค้า",
              "เรียงตามวันส่งสินค้า",
              "เรียงตามรหัสงาน"
            ]
          },
          {
            "id": "sales_analysis-cat-1-item-2",
            "label": "ยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า",
            "fullLabel": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า (SAR210C)",
            "code": "SAR210C",
            "href": "/sales-analysis/sar210c"
          },
          {
            "id": "sales_analysis-cat-1-item-3",
            "label": "ยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า",
            "fullLabel": "รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า (SAR220C)",
            "code": "SAR220C",
            "href": "/sales-analysis/sar220c"
          },
          {
            "id": "sales_analysis-cat-1-item-4",
            "label": "ยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า",
            "fullLabel": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า (SAR230C)",
            "code": "SAR230C",
            "href": "/sales-analysis/sar230c"
          },
          {
            "id": "sales_analysis-cat-1-item-5",
            "label": "ยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่",
            "fullLabel": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่ (SAR240C)",
            "code": "SAR240C",
            "href": "/sales-analysis/sar240c"
          },
          {
            "id": "sales_analysis-cat-1-item-6",
            "label": "ยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย",
            "fullLabel": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย (SAR250C)",
            "code": "SAR250C",
            "href": "/sales-analysis/sar250c"
          },
          {
            "id": "sales_analysis-cat-1-item-7",
            "label": "ยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย",
            "fullLabel": "รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย (SAR260C)",
            "code": "SAR260C",
            "href": "/sales-analysis/sar260c",
            "subitems": [
              "เรียงตามรหัสสินค้า",
              "เรียงตามลูกค้าและรหัสสินค้า"
            ]
          },
          {
            "id": "sales_analysis-cat-1-item-8",
            "label": "วิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า",
            "fullLabel": "รายงานวิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า (SAR270C)",
            "code": "SAR270C",
            "href": "/sales-analysis/sar270c"
          },
          {
            "id": "sales_analysis-cat-1-item-9",
            "label": "ยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า",
            "fullLabel": "รายงานยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า (SAR280C)",
            "code": "SAR280C",
            "href": "/sales-analysis/sar280c"
          },
          {
            "id": "sales_analysis-cat-1-item-10",
            "label": "วิเคราะห์อันดับยอดขายสินค้า",
            "fullLabel": "รายงานวิเคราะห์อันดับยอดขายสินค้า (SAR290C)",
            "code": "SAR290C",
            "href": "/sales-analysis/sar290c",
            "subitems": [
              "เรียงตามรหัสลูกค้า",
              "เรียงตามรหัสสินค้า",
              "เรียงตามรหัสงาน"
            ]
          }
        ]
      },
      {
        "id": "sales_analysis-cat-2",
        "name": "สอบถามข้อมูล",
        "items": [
          {
            "id": "sales_analysis-cat-2-item-1",
            "label": "สอบถามข้อมูลระบบวิเคราะห์ขาย",
            "fullLabel": "สอบถามข้อมูลระบบวิเคราะห์ขาย (SAQ110C)",
            "code": "SAQ110C",
            "href": "/sales-analysis/saq110c"
          }
        ]
      }
    ]
  },
  {
    "number": 14,
    "id": "gl",
    "name": "ระบบบัญชี",
    "key": "gl",
    "iconName": "BookOpen",
    "href": "/gl",
    "categories": [
      {
        "id": "gl-cat-1",
        "name": "กำหนดค่าเริ่มต้นระบบ",
        "items": [
          {
            "id": "gl-cat-1-item-1",
            "group": "บันทึกข้อมูล",
            "label": "ข้อมูลรหัสหลักของระบบ",
            "fullLabel": "บันทึกข้อมูลรหัสหลักของระบบ (GLM110C)",
            "code": "GLM110C",
            "href": "/gl/glm110",
            "hidden": true
          },
          {
            "id": "gl-cat-1-item-2",
            "group": "บันทึกข้อมูล",
            "label": "แผนผังขององค์กร",
            "fullLabel": "บันทึกแผนผังขององค์กร (GLM120C)",
            "code": "GLM120C",
            "href": "/gl/glm120c"
          },
          {
            "id": "gl-cat-1-item-3",
            "group": "บันทึกข้อมูล",
            "label": "แผนผังของรหัสบัญชี",
            "fullLabel": "บันทึกแผนผังของรหัสบัญชี (GLM130C)",
            "code": "GLM130C",
            "href": "/gl/glm130c"
          },
          {
            "id": "gl-cat-1-item-4",
            "group": "บันทึกข้อมูล",
            "label": "กำหนดงบประมาณ",
            "fullLabel": "กำหนดงบประมาณ (GLM140C)",
            "code": "GLM140C",
            "href": "/gl/glm140c"
          },
          {
            "id": "gl-cat-1-item-5",
            "group": "บันทึกข้อมูล",
            "label": "ยอดยกมาต้นงวด",
            "fullLabel": "บันทึกยอดยกมาต้นงวด (GLM150C)",
            "code": "GLM150C",
            "href": "/gl/glm150c"
          },
          {
            "id": "gl-cat-1-item-7",
            "group": "บันทึกข้อมูล",
            "label": "เชื่อมรหัสเจ้าหนี้",
            "fullLabel": "เชื่อมรหัสเจ้าหนี้ (GLM170C)",
            "code": "GLM170C",
            "href": "/gl/glm170c"
          },
          {
            "id": "gl-cat-1-item-6",
            "group": "บันทึกข้อมูล",
            "label": "เชื่อมรหัสลูกหนี้",
            "fullLabel": "เชื่อมรหัสลูกหนี้ (GLM160C)",
            "code": "GLM160C",
            "href": "/gl/glm160c"
          },
          {
            "id": "gl-cat-1-item-6b",
            "group": "บันทึกข้อมูล",
            "label": "เชื่อมรหัสลูกหนี้/เงินจ่ายคืน",
            "fullLabel": "เชื่อมรหัสลูกหนี้/เงินจ่ายคืน (GLM161C)",
            "code": "GLM161C",
            "href": "/gl/glm161c",
            "hidden": true
          },
          {
            "id": "gl-cat-1-item-8",
            "group": "บันทึกข้อมูล",
            "label": "เชื่อมรหัสสินค้า (ซื้อ)",
            "fullLabel": "เชื่อมรหัสสินค้า (ซื้อ) (GLM180C)",
            "code": "GLM180C",
            "href": "/gl/glm180c"
          },
          {
            "id": "gl-cat-1-item-9",
            "group": "บันทึกข้อมูล",
            "label": "เชื่อมรหัสสินค้า (ขาย)",
            "fullLabel": "เชื่อมรหัสสินค้า (ขาย) (GLM181C)",
            "code": "GLM181C",
            "href": "/gl/glm181c"
          },
          {
            "id": "gl-cat-1-item-10",
            "group": "บันทึกข้อมูล",
            "label": "ผังบัญชีสินค้าคงคลัง",
            "fullLabel": "ผังบัญชีสินค้าคงคลัง (GLM200C)",
            "code": "GLM200C",
            "href": "/gl/glm200c"
          },
          {
            "id": "gl-cat-1-item-11",
            "group": "บันทึกข้อมูล",
            "label": "เชื่อมประเภทเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี",
            "fullLabel": "บันทึกเชื่อมประเภทเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี (GLM220C)",
            "code": "GLM220C",
            "href": "/gl/glm220c",
            "hidden": true
          },
          {
            "id": "gl-cat-2-item-1",
            "group": "รายงาน",
            "label": "ข้อมูลรหัสหลักของระบบ",
            "fullLabel": "รายงานข้อมูลรหัสหลักของระบบ (GLR110C)",
            "code": "GLR110C",
            "href": "/gl/glr110c",
            "hidden": true
          },
          {
            "id": "gl-cat-2-item-2",
            "group": "รายงาน",
            "label": "แผนผังขององค์กร",
            "fullLabel": "รายงานแผนผังขององค์กร (GLR120C)",
            "code": "GLR120C",
            "href": "/gl/glr120c"
          },
          {
            "id": "gl-cat-2-item-3",
            "group": "รายงาน",
            "label": "แผนผังของรหัสบัญชี",
            "fullLabel": "รายงานแผนผังของรหัสบัญชี (GLR130C)",
            "code": "GLR130C",
            "href": "/gl/glr130c"
          },
          {
            "id": "gl-cat-2-item-4",
            "group": "รายงาน",
            "label": "กำหนดงบประมาณ",
            "fullLabel": "รายงานกำหนดงบประมาณ (GLR140C)",
            "code": "GLR140C",
            "href": "/gl/glr140c"
          },
          {
            "id": "gl-cat-2-item-5",
            "group": "รายงาน",
            "label": "ยอดยกมาต้นงวด",
            "fullLabel": "รายงานยอดยกมาต้นงวด (GLR150C)",
            "code": "GLR150C",
            "href": "/gl/glr150c"
          },
          {
            "id": "gl-cat-2-item-7",
            "group": "รายงาน",
            "label": "เชื่อมรหัสเจ้าหนี้",
            "fullLabel": "รายงานเชื่อมรหัสเจ้าหนี้ (GLR170C)",
            "code": "GLR170C",
            "href": "/gl/glr170c"
          },
          {
            "id": "gl-cat-2-item-6",
            "group": "รายงาน",
            "label": "เชื่อมรหัสลูกหนี้",
            "fullLabel": "รายงานเชื่อมรหัสลูกหนี้ (GLR160C)",
            "code": "GLR160C",
            "href": "/gl/glr160c"
          },
          {
            "id": "gl-cat-2-item-6b",
            "group": "รายงาน",
            "label": "เชื่อมรหัสลูกหนี้/เงินจ่ายคืน",
            "fullLabel": "รายงานเชื่อมรหัสลูกหนี้/เงินจ่ายคืน (GLR161C)",
            "code": "GLR161C",
            "href": "/gl/glr161c",
            "hidden": true
          },
          {
            "id": "gl-cat-2-item-8",
            "group": "รายงาน",
            "label": "เชื่อมรหัสสินค้า (ซื้อ)",
            "fullLabel": "รายงานเชื่อมรหัสสินค้า (ซื้อ) (GLR180C)",
            "code": "GLR180C",
            "href": "/gl/glr180c"
          },
          {
            "id": "gl-cat-2-item-9",
            "group": "รายงาน",
            "label": "เชื่อมรหัสสินค้า (ขาย)",
            "fullLabel": "รายงานเชื่อมรหัสสินค้า (ขาย) (GLR181C)",
            "code": "GLR181C",
            "href": "/gl/glr181c"
          },
          {
            "id": "gl-cat-2-item-10",
            "group": "รายงาน",
            "label": "ผังบัญชีสินค้าคงคลัง",
            "fullLabel": "รายงานผังบัญชีสินค้าคงคลัง (GLR200C)",
            "code": "GLR200C",
            "href": "/gl/glr200c"
          },
          {
            "id": "gl-cat-2-item-11",
            "group": "รายงาน",
            "label": "เชื่อมระหว่างชนิดความเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี",
            "fullLabel": "รายงานเชื่อมระหว่างชนิดความเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี (GLR220C)",
            "code": "GLR220C",
            "href": "/gl/glr220m",
            "hidden": true
          }
        ]
      },
      {
        "id": "gl-cat-3",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "gl-cat-3-item-1",
            "group": "ลงบัญชีประจำวัน",
            "label": "บันทึกสมุดรายวัน",
            "fullLabel": "บันทึกสมุดรายวัน (GLM210C)",
            "code": "GLM210C",
            "href": "/gl/glm210c"
          },
          {
            "id": "gl-cat-3-item-2",
            "group": "ลงบัญชีประจำวัน",
            "label": "พิมพ์แบบฟอร์ม",
            "fullLabel": "พิมพ์แบบฟอร์ม (APR410C)",
            "code": "APR410C",
            "href": "/gl/apr410c"
          },
          {
            "id": "gl-cat-3-item-3",
            "group": "รายงานตรวจสอบ",
            "label": "แยกตามวันที่",
            "fullLabel": "แยกตามวันที่ (GLR210C)",
            "code": "GLR210C",
            "href": "/gl/glr210c"
          },
          {
            "id": "gl-cat-3-item-4",
            "group": "รายงานตรวจสอบ",
            "label": "ความสมดุลเอกสาร",
            "fullLabel": "ความสมดุลเอกสาร (GLR220C)",
            "code": "GLR220C",
            "href": "/gl/glr220c"
          },
          {
            "id": "gl-cat-3-item-5",
            "group": "รายงานตรวจสอบ",
            "label": "รายงาน สรุปสมุดรายวันทั้งหมด",
            "fullLabel": "รายงาน สรุปสมุดรายวันทั้งหมด (GLR222C)",
            "code": "GLR222C",
            "href": "/gl/glr222c"
          },
          {
            "id": "gl-cat-3-item-6",
            "label": "ขั้นตอนของการห้ามแก้ไขข้อมูล",
            "fullLabel": "ขั้นตอนของการห้ามแก้ไขข้อมูล",
            "code": "GLP210C",
            "href": "/gl/glp210c",
            "hidden": true
          }
        ]
      },
      {
        "id": "gl-cat-4",
        "name": "รายงาน",
        "items": [
          {
            "id": "gl-cat-4-item-1",
            "group": "บัญชีแยกประเภท",
            "label": "แยกตามวันที่เอกสาร",
            "fullLabel": "รายงานบัญชีแยกประเภทประจำเดือน (GLR310C)",
            "code": "GLR310C",
            "href": "/gl/glr310c",
            "subitems": [
              "เรียงตามรหัสบัญชีและแผนก",
              "เรียงตามรหัสบัญชี"
            ]
          },
          {
            "id": "gl-cat-4-item-2",
            "group": "บัญชีแยกประเภท",
            "label": "แยกตามเจ้าหนี้/ลูกหนี้",
            "fullLabel": "รายงานบัญชีแยกประเภทประจำเดือน แยกตามรหัสเจ้าหนี้และลูกหนี้ (GLR312C)",
            "code": "GLR312C",
            "href": "/gl/glr312c",
            "subitems": [
              "เรียงตามรหัสบัญชีและรหัสเจ้าหนี้/ลูกหนี้",
              "เรียงตามรหัสเจ้าหนี้/ลูกหนี้และรหัสบัญชี"
            ]
          },
          {
            "id": "gl-cat-4-item-3",
            "group": "บัญชีแยกประเภท",
            "label": "แยกตามสมุดรายวัน",
            "fullLabel": "รายงานบัญชีแยกประเภทประจำเดือน แยกตามสมุดรายวัน (GLR320C)",
            "code": "GLR320C",
            "href": "/gl/glr320c"
          },
          {
            "id": "gl-cat-4-item-4",
            "group": "งบทดลอง",
            "label": "แยกตามรหัสบัญชี",
            "fullLabel": "รายงานงบทดลองแยกตามแผนกและรหัสบัญชี (GLR330C)",
            "code": "GLR330C",
            "href": "/gl/glr330c"
          },
          {
            "id": "gl-cat-4-item-5",
            "group": "งบทดลอง",
            "label": "แยกตามบริษัท",
            "fullLabel": "รายงานงบทดลองแยกตามบริษัทและรหัสบัญชี (GLR340C)",
            "code": "GLR340C",
            "href": "/gl/glr340c",
            "subitems": [
              "แบบรายละเอียด",
              "แบบสรุป"
            ]
          },
          {
            "id": "gl-cat-4-item-6",
            "group": "งบทดลอง",
            "label": "แยกตามจัดกลุ่มแผนก",
            "fullLabel": "รายงานงบทดลองแยกตามบริษัท (การจัดกลุ่มแผนก) (GLR350C)",
            "code": "GLR350C",
            "href": "/gl/glr350c"
          },
          {
            "id": "gl-cat-4-item-7",
            "group": "งบทดลอง",
            "label": "แยกตามแผนก/ทั้งปี",
            "fullLabel": "รายงาน งบทดลอง แยกตามแผนก ทั้งปี (GLR370C)",
            "code": "GLR370C",
            "href": "/gl/glr370c"
          },
          {
            "id": "gl-cat-4-item-8",
            "group": "งบทดลอง",
            "label": "เปรียบเทียบงบประมาณ",
            "fullLabel": "รายงาน งบทดลอง ทั้งปี เปรียบเทียบงบประมาณ (GLR372C)",
            "code": "GLR372C",
            "href": "/gl/glr372c"
          }
        ]
      },
      {
        "id": "gl-cat-5",
        "name": "สอบถามข้อมูล",
        "items": [
          {
            "id": "gl-cat-5-item-1",
            "label": "สอบถามข้อมูลระบบบัญชี",
            "fullLabel": "สอบถามข้อมูลระบบบัญชี (GLQ110C)",
            "code": "GLQ110C",
            "href": "/gl/glq110c"
          }
        ]
      },
      {
        "id": "gl-cat-6",
        "name": "ปิดสิ้นเดือน",
        "items": [
          {
            "id": "gl-cat-6-item-1",
            "group": "ประมวลผล",
            "label": "เข้างบทดลอง",
            "fullLabel": "ประมวลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง (GLP110C)",
            "code": "GLP110C",
            "href": "/gl/glp110c"
          },
          {
            "id": "gl-cat-6-item-2",
            "group": "ประมวลผล",
            "label": "สินค้าคงเหลือปลายงวด",
            "fullLabel": "ประมวลข้อมูลสินค้าคงเหลือปลายงวดไปงบทดลอง (GLP120C)",
            "code": "GLP120C",
            "href": "/gl/glp120c"
          }
        ]
      },
      {
        "id": "gl-cat-7",
        "name": "ปิดสิ้นปี",
        "items": [
          {
            "id": "gl-cat-7-item-1",
            "group": "ประมวลผล",
            "label": "เข้ากำไร(ขาดทุน)สะสม",
            "fullLabel": "โอนบัญชีรายได้และค่าใช้จ่ายเข้าบัญชีกำไร(ขาดทุน)สะสม (GLP420C)",
            "code": "GLP420C",
            "href": "/gl/glp420c"
          },
          {
            "id": "gl-cat-7-item-2",
            "group": "ประมวลผล",
            "label": "ยอดยกมาปีถัดไป",
            "fullLabel": "โอนเข้ายอดยกมาของปีถัดไป (GLP430C)",
            "code": "GLP430C",
            "href": "/gl/glp430c"
          },
          {
            "id": "gl-cat-7-item-3",
            "group": "รายงาน",
            "label": "บัญชีแยกประเภททั้งปี",
            "fullLabel": "รายงานบัญชีแยกประเภททั้งปี (GLR410C)",
            "code": "GLR410C",
            "href": "/gl/glr410c",
            "subitems": [
              "เรียงตามรหัสบัญชีและแผนก",
              "เรียงตามรหัสบัญชี"
            ]
          }
        ]
      }
    ]
  },
  {
    "number": 15,
    "id": "finance",
    "name": "ระบบรายงานการเงิน",
    "key": "finance",
    "iconName": "Landmark",
    "href": "/finance",
    "categories": [
      {
        "id": "finance-cat-1",
        "name": "กำหนดรูปแบบรายงาน",
        "items": [
          {
            "id": "finance-cat-1-item-1",
            "group": "บันทึกข้อมูล",
            "label": "ข้อความรูปแบบรายงาน",
            "fullLabel": "บันทึกข้อความหน้ารูปแบบรายงาน (FNM110C)",
            "code": "FNM110C",
            "href": "/finance/fnm110c"
          },
          {
            "id": "finance-cat-1-item-2",
            "group": "บันทึกข้อมูล",
            "label": "รหัสบัญชีภายใต้รายงาน",
            "fullLabel": "บันทึกรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน (FNM120C)",
            "code": "FNM120C",
            "href": "/finance/fnm120c"
          },
          {
            "id": "finance-cat-1-item-3",
            "group": "บันทึกข้อมูล",
            "label": "บรรทัดยอดรวมรายงาน",
            "fullLabel": "บันทึกบรรทัดรายงานยอดรวม (FNM130C)",
            "code": "FNM130C",
            "href": "/finance/fnm130c"
          },
          {
            "id": "finance-cat-1-item-4",
            "group": "บันทึกข้อมูล",
            "label": "คัดลอกสูตรรหัสรายงาน",
            "fullLabel": "คัดลอกสูตรจากหน้างบแรกไปเป็นวิเคราะห์รูปแบบต่อไป (FNM140C)",
            "code": "FNM140C",
            "href": "/finance/fnm140c"
          },
          {
            "id": "finance-cat-1-item-5",
            "group": "บันทึกข้อมูล",
            "label": "%ปันส่วนรายได้/คชจ",
            "fullLabel": "บันทึก %การปันส่วนของรายได้และค่าใช้จ่าย (FNM150C)",
            "code": "FNM150C",
            "href": "/finance/fnm150c"
          },
          {
            "id": "finance-cat-1-item-6",
            "group": "รายงาน",
            "label": "ข้อความรูปแบบรายงาน",
            "fullLabel": "รายงานข้อความหน้ารูปแบบรายงาน (FNR110C)",
            "code": "FNR110C",
            "href": "/finance/fnr110c"
          },
          {
            "id": "finance-cat-1-item-7",
            "group": "รายงาน",
            "label": "รหัสบัญชีภายใต้รายงาน",
            "fullLabel": "รายงานรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน (FNR120C)",
            "code": "FNR120C",
            "href": "/finance/fnr120c"
          },
          {
            "id": "finance-cat-1-item-8",
            "group": "รายงาน",
            "label": "บรรทัดยอดรวมรายงาน",
            "fullLabel": "รายงานบรรทัดรายงานยอดรวม (FNR130C)",
            "code": "FNR130C",
            "href": "/finance/fnr130c"
          }
        ]
      },
      {
        "id": "finance-cat-2",
        "name": "คำนวณ",
        "items": [
          {
            "id": "finance-cat-2-item-1",
            "label": "รหัสที่ต้องการคำนวณ",
            "fullLabel": "กำหนดรูปแบบรายงานที่ต้องการคำนวณ (FNM210C)",
            "code": "FNM210C",
            "href": "/finance/fnm210c"
          },
          {
            "id": "finance-cat-2-item-2",
            "label": "รายงานรหัสที่ต้องการคำนวณ",
            "fullLabel": "รายงานรูปแบบรายงานที่ต้องการคำนวณ (FNR210C)",
            "code": "FNR210C",
            "href": "/finance/fnr210c"
          },
          {
            "id": "finance-cat-2-item-3",
            "label": "เตรียมสร้างรูปแบบรายงาน",
            "fullLabel": "เตรียมสร้างรูปแบบรายงานก่อนคำนวณ (FNP210C)",
            "code": "FNP210C",
            "href": "/finance/fnp210c"
          },
          {
            "id": "finance-cat-2-item-4",
            "label": "คัดลอกไปกระดาษทำการ",
            "fullLabel": "คัดลอกงบทดลองจริงไปยังกระดาษทำการ (FNP220C)",
            "code": "FNP220C",
            "href": "/finance/fnp220c"
          },
          {
            "id": "finance-cat-2-item-5",
            "label": "ปรับปรุงกระดาษทำการ",
            "fullLabel": "ปรับปรุงแก้ไขตัวเลขบนกระดาษทำการ (FNM220C)",
            "code": "FNM220C",
            "href": "/finance/fnm220c"
          },
          {
            "id": "finance-cat-2-item-6",
            "label": "รายงานหลังปรับปรุง",
            "fullLabel": "รายงานงบทดลองภายหลังปรับปรุง (FNR220C)",
            "code": "FNR220C",
            "href": "/finance/fnr220c",
            "subitems": [
              "แบบรายละเอียด",
              "แบบสรุป"
            ]
          },
          {
            "id": "finance-cat-2-item-7",
            "label": "คำนวณ รหัสรายงานที่กำหนด",
            "fullLabel": "คำนวณงบทดลองหลังปรับปรุง สู่รูปแบบรายงานที่กำหนด (FNP230C)",
            "code": "FNP230C",
            "href": "/finance/fnp230c"
          }
        ]
      },
      {
        "id": "finance-cat-3",
        "name": "รูปแบบรายงาน",
        "items": [
          {
            "id": "finance-cat-3-item-1",
            "label": "ระหว่างเดือนปัจจุบัน.....เดือนที่แล้ว",
            "fullLabel": "ระหว่างเดือนปัจจุบัน.....เดือนที่แล้ว (FNR310C)",
            "code": "FNR310C",
            "href": "/finance/fnr310c"
          },
          {
            "id": "finance-cat-3-item-2",
            "label": "เดือนปัจจุบัน,งบประมาณ,ผลต่าง,%...สะสมทั้งปี,งบประมาณ,ผลต่าง,%",
            "fullLabel": "เดือนปัจจุบัน,งบประมาณ,ผลต่าง,%...สะสมทั้งปี,งบประมาณ,ผลต่าง,% (FNR320C)",
            "code": "FNR320C",
            "href": "/finance/fnr320c"
          },
          {
            "id": "finance-cat-3-item-3",
            "label": "เดือนปัจจุบัน,%,งบประมาณ,%...สะสมทั้งปี,%,งบประมาณ,%",
            "fullLabel": "เดือนปัจจุบัน,%,งบประมาณ,%...สะสมทั้งปี,%,งบประมาณ,% (FNR330C)",
            "code": "FNR330C",
            "href": "/finance/fnr330c"
          },
          {
            "id": "finance-cat-3-item-4",
            "label": "เดือนปัจจุบัน1,2,ผลต่าง,%...สะสมทั้งปี1,2,ผลต่าง,%",
            "fullLabel": "เดือนปัจจุบัน1,2,ผลต่าง,%...สะสมทั้งปี1,2,ผลต่าง,% (FNR340C)",
            "code": "FNR340C",
            "href": "/finance/fnr340c"
          },
          {
            "id": "finance-cat-3-item-5",
            "label": "เดือนปัจจุบัน-งบประมาณ,%,เดือนปัจจุบัน,%....สะสมทั้งปี-งบประมาณ,%,ปีปัจจุบัน,%",
            "fullLabel": "เดือนปัจจุบัน-งบประมาณ,%,เดือนปัจจุบัน,%....สะสมทั้งปี-งบประมาณ,%,ปีปัจจุบัน,% (FNR350C)",
            "code": "FNR350C",
            "href": "/finance/fnr350c"
          },
          {
            "id": "finance-cat-3-item-6",
            "label": "%จำนวนเงิน1,%จำนวนเงิน2,%จำนวนเงิน3,%จำนวนเงิน4,%จำนวนเงิน5",
            "fullLabel": "%จำนวนเงิน1,%จำนวนเงิน2,%จำนวนเงิน3,%จำนวนเงิน4,%จำนวนเงิน5 (FNR360C)",
            "code": "FNR360C",
            "href": "/finance/fnr360c"
          },
          {
            "id": "finance-cat-3-item-7",
            "label": "สะสม,%,สะสม-ต้นงวด,%,สะสมปีที่แล้ว,%,ผลต่างปีที่แล้ว%,ผลต่างต้นงวด%",
            "fullLabel": "สะสม,%,สะสม-ต้นงวด,%,สะสมปีที่แล้ว,%,ผลต่างปีที่แล้ว%,ผลต่างต้นงวด% (FNR370C)",
            "code": "FNR370C",
            "href": "/finance/fnr370c"
          },
          {
            "id": "finance-cat-3-item-8",
            "label": "สะสม%,งบประมาณ%,ปีที่แล้ว,%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว%",
            "fullLabel": "สะสม%,งบประมาณ%,ปีที่แล้ว,%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว% (FNR380C)",
            "code": "FNR380C",
            "href": "/finance/fnr380c"
          },
          {
            "id": "finance-cat-3-item-9",
            "label": "เดือนปัจจุบัน,งบประมาณ%,ปีที่แล้ว%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว%",
            "fullLabel": "เดือนปัจจุบัน,งบประมาณ%,ปีที่แล้ว%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว% (FNR390C)",
            "code": "FNR390C",
            "href": "/finance/fnr390c"
          },
          {
            "id": "finance-cat-3-item-10",
            "label": "สอบถามข้อมูลงบการเงินตามรูปแบบ",
            "fullLabel": "สอบถามข้อมูลงบการเงินตามรูปแบบ (FNQ310C)",
            "code": "FNQ310C",
            "href": "/finance/fnq310c"
          }
        ]
      },
      {
        "id": "finance-cat-4",
        "name": "คัดลอกกระดาษทำการ",
        "items": [
          {
            "id": "finance-cat-4-item-1",
            "label": "เข้าแฟ้มประจำเดือน",
            "fullLabel": "คัดลอกกระดาษทำการเข้าแฟ้มประวัติประจำเดือน (FNP310C)",
            "code": "FNP310C",
            "href": "/finance/fnp310c"
          },
          {
            "id": "finance-cat-4-item-2",
            "label": "เข้าแฟ้มประจำปี",
            "fullLabel": "คัดลอกกระดาษทำการเข้าแฟ้มประวัติประจำปี (FNP320C)",
            "code": "FNP320C",
            "href": "/finance/fnp320c"
          }
        ]
      },
      {
        "id": "finance-cat-5",
        "name": "สำรองข้อมูล",
        "items": [
          {
            "id": "finance-cat-5-item-1",
            "label": "สำรองข้อมูล",
            "fullLabel": "สำรองข้อมูลโครงสร้างและสูตรระบบการเงิน (FNP330C)",
            "code": "FNP330C",
            "href": "/finance/fnp330c"
          }
        ]
      }
    ]
  },
  {
    "number": 16,
    "id": "assets",
    "name": "ระบบทรัพย์สิน",
    "key": "assets",
    "iconName": "Building2",
    "href": "/assets",
    "categories": [
      {
        "id": "assets-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "assets-cat-1-item-1",
            "label": "ค่าเสื่อมสะสมคงค้าง",
            "fullLabel": "บันทึก ยอดค่าเสื่อมสะสมคงค้างของระบบทรัพย์สิน (GLM190C)",
            "code": "GLM190C",
            "href": "/assets/glm190c"
          },
          {
            "id": "assets-cat-1-item-2",
            "label": "ทรัพย์สินเสียหาย",
            "fullLabel": "บันทึก/แก้ไข การตัดทรัพย์สินเสียหาย (GLM320C)",
            "code": "GLM320C",
            "href": "/assets/glm320c"
          },
          {
            "id": "assets-cat-1-item-3",
            "label": "ขายทรัพย์สิน",
            "fullLabel": "บันทึก/แก้ไข การขายทรัพย์สิน (GLM330C)",
            "code": "GLM330C",
            "href": "/assets/glm330c"
          },
          {
            "id": "assets-cat-1-item-4",
            "label": "บริจาคทรัพย์สิน",
            "fullLabel": "บันทึก/แก้ไข การบริจาคทรัพย์สิน  (GLM340C)",
            "code": "GLM340C",
            "href": "/assets/glm340c"
          },
          {
            "id": "assets-cat-1-item-5",
            "label": "โอน ระหว่างสาขา",
            "fullLabel": "บันทึก/แก้ไข การโอน ทรัพย์สินระหว่างสาขา (GLM310C)",
            "code": "GLM310C",
            "href": "/assets/glm310c"
          }
        ]
      },
      {
        "id": "assets-cat-2",
        "name": "รายงาน",
        "items": [
          {
            "id": "assets-cat-2-item-1",
            "label": "ทะเบียนทรัพย์สิน",
            "fullLabel": "รายงาน ทะเบียนทรัพย์สิน (GLR530C)",
            "code": "GLR530C",
            "href": "/assets/glr530c"
          },
          {
            "id": "assets-cat-2-item-2",
            "label": "สรุปค่าเสื่อมสะสม",
            "fullLabel": "รายงาน สรุปค่าเสื่อมสะสม (GLR520C)",
            "code": "GLR520C",
            "href": "/assets/glr520c"
          },
          {
            "id": "assets-cat-2-item-3",
            "label": "รายละเอียดค่าเสื่อมสะสม",
            "fullLabel": "รายงาน รายละเอียดค่าเสื่อมสะสม (GLR510C)",
            "code": "GLR510C",
            "href": "/assets/glr510c"
          },
          {
            "id": "assets-cat-2-item-4",
            "label": "ประเภทเคลื่อนไหว",
            "fullLabel": "รายงาน ประเภทเคลื่อนไหวทรัพย์สิน (GLR540C)",
            "code": "GLR540C",
            "href": "/assets/glr540c"
          },
          {
            "id": "assets-cat-2-item-5",
            "label": "ผลกำไร / ขาดทุน",
            "fullLabel": "รายงาน ผลกำไร/ขาดทุน การขายทรัพย์สิน (GLR560C)",
            "code": "GLR560C",
            "href": "/assets/glr560c"
          }
        ]
      },
      {
        "id": "assets-cat-3",
        "name": "ประมวลผล",
        "items": [
          {
            "id": "assets-cat-3-item-1",
            "label": "ประมวลผล",
            "fullLabel": "ประมวลผล ระบบทรัพย์สิน เข้าระบบบัญชี - สิ้นเดือน (GLP610C)",
            "code": "GLP610C",
            "href": "/assets/glp610c"
          }
        ]
      }
    ]
  },
  {
    "number": 17,
    "id": "tax",
    "name": "ระบบภาษี",
    "key": "tax",
    "iconName": "Calculator",
    "href": "/tax",
    "categories": [
      {
        "id": "tax-cat-1",
        "name": "ระบบจัดซื้อ",
        "items": [
          {
            "id": "tax-cat-1-item-1",
            "group": "บันทึกข้อมูล",
            "label": "เปลี่ยนสถานะใบแจ้งหนี้",
            "fullLabel": "เปลี่ยนใบแจ้งหนี้เป็นใบกำกับ (APM300C)",
            "code": "APM300C",
            "href": "/tax/apm300c"
          },
          {
            "id": "tax-cat-1-item-2",
            "group": "บันทึกข้อมูล",
            "label": "แก้ไขใบกำกับภาษี",
            "fullLabel": "แก้ไขใบกำกับภาษีซื้อ (APM330C)",
            "code": "APM330C",
            "href": "/tax/apm330c"
          },
          {
            "id": "tax-cat-1-item-3",
            "group": "บันทึกข้อมูล",
            "label": "เลือกใบกำกับที่ต้องยื่น",
            "fullLabel": "เลือกใบกำกับภาษีซื้อที่ต้องยื่น (APM320C)",
            "code": "APM320C",
            "href": "/tax/apm320c"
          },
          {
            "id": "tax-cat-3-item-1",
            "group": "รายงานตรวจสอบประจำวัน",
            "label": "ตรวจสอบภาษีมูลค่าเพิ่ม",
            "fullLabel": "รายงานตรวจสอบภาษีมูลค่าเพิ่ม (APR120C)",
            "code": "APR120C",
            "href": "/tax/apr120c",
            "subitems": [
              "รายงานภาษีซื้อ",
              "รายงานภาษีขาย"
            ]
          },
          {
            "id": "tax-cat-1-item-4",
            "group": "รายงาน",
            "label": "แบบฟอร์มภาษีซื้อ",
            "fullLabel": "รายงานแบบฟอร์มยื่นภาษีซื้อ (APR410C)",
            "code": "APR410C",
            "href": "/tax/apr410c"
          },
          {
            "id": "tax-cat-1-item-5",
            "group": "รายงาน",
            "label": "รายงานภาษีซื้อ",
            "fullLabel": "รายงานภาษีซื้อ (APR420C)",
            "code": "APR420C",
            "href": "/tax/apr420c"
          },
          {
            "id": "tax-cat-1-item-6",
            "group": "รายงาน",
            "label": "ภาษีซื้อไม่ถึงกำหนด",
            "fullLabel": "รายงานภาษีซื้อที่ยังไม่ถึงกำหนด (APR300C)",
            "code": "APR300C",
            "href": "/tax/apr300c"
          },
          {
            "id": "tax-cat-1-item-7",
            "group": "รายงาน",
            "label": "ภาษีหัก ณ ที่จ่าย",
            "fullLabel": "รายงานภาษีเงินได้หัก ณ ที่จ่าย ภ.ง.ด.3/53/1/2 (APR450C)",
            "code": "APR450C",
            "href": "/tax/apr450c",
            "subitems": [
              "รายงานตรวจสอบ",
              "ใบแนบแบบฟอร์ม ภ.ง.ด."
            ]
          }
        ]
      },
      {
        "id": "tax-cat-2",
        "name": "ระบบขาย",
        "items": [
          {
            "id": "tax-cat-2-item-1",
            "group": "บันทึกข้อมูล",
            "label": "แก้ไขใบกำกับภาษี",
            "fullLabel": "แก้ไขใบกำกับภาษีขาย (ARM310C)",
            "code": "ARM310C",
            "href": "/tax/arm310c"
          },
          {
            "id": "tax-cat-2-item-2",
            "group": "บันทึกข้อมูล",
            "label": "เลือกใบกำกับที่ต้องยื่น",
            "fullLabel": "เลือกใบกำกับภาษีขายที่ต้องยื่น (ARM320C)",
            "code": "ARM320C",
            "href": "/tax/arm320c"
          },
          {
            "id": "tax-cat-2-item-3",
            "group": "บันทึกข้อมูล",
            "label": "แก้ไขหนังสือรับรอง",
            "fullLabel": "แก้ไขหนังสือรับรองการหักภาษี ณ ที่จ่าย (ARM410C)",
            "code": "ARM410C",
            "href": "/tax/arm410c"
          },
          {
            "id": "tax-cat-2-item-4",
            "group": "รายงาน",
            "label": "แบบฟอร์มภาษีขาย",
            "fullLabel": "รายงานภาษีขาย (ARR420C)",
            "code": "ARR420C",
            "href": "/tax/arr420c"
          },
          {
            "id": "tax-cat-2-item-5",
            "group": "รายงาน",
            "label": "หนังสือรับรอง ภงด",
            "fullLabel": "รายงานหนังสือรับรองการหักภาษี ณ ที่จ่าย (ARR430C)",
            "code": "ARR430C",
            "href": "/tax/arr430c"
          }
        ]
      }
    ]
  },
  {
    "number": 22,
    "id": "insurance",
    "name": "ระบบติดตามต่อประกัน",
    "key": "insurance",
    "iconName": "ShieldCheck",
    "href": "/insurance",
    "hidden": false,
    "categories": [
      {
        "id": "insurance-cat-1",
        "name": "บันทึก",
        "items": [
          {
            "id": "insurance-cat-1-item-1",
            "label": "กำหนดชื่อค่าบริการ",
            "fullLabel": "กำหนดชื่อค่าบริการ (PMM130)",
            "code": "PMM130",
            "href": "/insurance/pmm130"
          },
          {
            "id": "insurance-cat-1-item-2",
            "label": "สถานะต่อประกัน",
            "fullLabel": "สถานะต่อประกัน (PMM110)",
            "code": "PMM110",
            "href": "/insurance/pmm110"
          },
          {
            "id": "insurance-cat-1-item-3",
            "label": "รับเงินค่าต่อประกันปีถัดไป",
            "fullLabel": "รับเงินค่าต่อประกันปีถัดไป (PMM120)",
            "code": "PMM120",
            "href": "/insurance/pmm120"
          }
        ]
      },
      {
        "id": "insurance-cat-2",
        "name": "รายงาน",
        "items": [
          {
            "id": "insurance-cat-2-item-1",
            "label": "ข้อมูลประกันภัย (รถใหม่)",
            "fullLabel": "ข้อมูลประกันภัย (รถใหม่) (PMR110)",
            "code": "PMR110",
            "href": "/insurance/pmr110"
          },
          {
            "id": "insurance-cat-2-item-2",
            "label": "สถานะต่อประกัน",
            "fullLabel": "รายงานสถานะต่อประกัน (PMR120)",
            "code": "PMR120",
            "href": "/insurance/pmr120"
          },
          {
            "id": "insurance-cat-2-item-3",
            "label": "รับเงินต่อประกัน",
            "fullLabel": "รายงานรับเงินต่อประกัน (PMR130)",
            "code": "PMR130",
            "href": "/insurance/pmr130"
          },
          {
            "id": "insurance-cat-2-item-4",
            "label": "เคลื่อนไหวต่อประกัน",
            "fullLabel": "รายงานเคลื่อนไหวต่อประกัน (PMR140)",
            "code": "PMR140",
            "href": "/insurance/pmr140"
          },
          {
            "id": "insurance-cat-2-item-5",
            "label": "ผลกำไรขาดทุนค่าบริการ",
            "fullLabel": "รายงานผลกำไรขาดทุนค่าบริการ (PMR150)",
            "code": "PMR150",
            "href": "/insurance/pmr150"
          }
        ]
      },
      {
        "id": "insurance-cat-3",
        "name": "สอบถาม",
        "items": [
          {
            "id": "insurance-cat-3-item-1",
            "label": "สอบถาม",
            "fullLabel": "สอบถามข้อมูลติดตามต่อประกัน (PMQ110)",
            "code": "PMQ110",
            "href": "/insurance/pmq110"
          }
        ]
      }
    ]
  },
  {
    "number": 18,
    "id": "service_center",
    "name": "ระบบศูนย์บริการ",
    "key": "service-center",
    "iconName": "Wrench",
    "href": "/service-center",
    "categories": [
      {
        "id": "service_center-cat-1",
        "name": "ค่าเริ่มต้น",
        "items": [
          {
            "id": "service_center-cat-1-item-1",
            "label": "โอนย้ายรหัส เจ้าหนี้/ลูกหนี้",
            "fullLabel": "โอนย้ายรหัส เจ้าหนี้/ลูกหนี้ (MRM110)",
            "code": "MRM110",
            "href": "/service-center/mrm110"
          }
        ]
      },
      {
        "id": "service_center-cat-2",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "service_center-cat-2-item-1",
            "label": "รับเงินค่าอะไหล่",
            "fullLabel": "รับเงินค่าอะไหล่ (MRM210)",
            "code": "MRM210",
            "href": "/service-center/mrm210"
          },
          {
            "id": "service_center-cat-2-item-2",
            "label": "รับเงินค่าบริการ",
            "fullLabel": "รับเงินค่าบริการ (MRM220)",
            "code": "MRM220",
            "href": "/service-center/mrm220"
          },
          {
            "id": "service_center-cat-2-item-3",
            "label": "รับเงินมัดจำล่วงหน้า",
            "fullLabel": "รับเงินมัดจำล่วงหน้า (MRM130)",
            "code": "MRM130",
            "href": "/service-center/mrm130"
          },
          {
            "id": "service_center-cat-2-item-4",
            "label": "รับเงินอื่นๆ",
            "fullLabel": "รับเงินอื่นๆ (MRM260)",
            "code": "MRM260",
            "href": "/service-center/mrm260"
          },
          {
            "id": "service_center-cat-2-item-5",
            "label": "รับเงินเครดิตโน้ตล่วงหน้า",
            "fullLabel": "รับเงินเครดิตโน้ตล่วงหน้า (MRM250)",
            "code": "MRM250",
            "href": "/service-center/mrm250"
          },
          {
            "id": "service_center-cat-2-item-6",
            "label": "เจ้าหนี้ค่าอะไหล่",
            "fullLabel": "เจ้าหนี้ค่าอะไหล่ (MRM230)",
            "code": "MRM230",
            "href": "/service-center/mrm230"
          },
          {
            "id": "service_center-cat-2-item-7",
            "label": "เจ้าหนี้ค่าบริการ",
            "fullLabel": "เจ้าหนี้ค่าบริการ (MRM240)",
            "code": "MRM240",
            "href": "/service-center/mrm240"
          }
        ]
      },
      {
        "id": "service_center-cat-3",
        "name": "ประมวลผล",
        "items": [
          {
            "id": "service_center-cat-3-item-1",
            "group": "ประจำวัน",
            "label": "ระบบรับเงิน",
            "fullLabel": "ประมวลผลระบบรับเงินประจำวัน (MRP110)",
            "code": "MRP110",
            "href": "/service-center/mrp110"
          },
          {
            "id": "service_center-cat-3-item-2",
            "group": "ประจำเดือน",
            "label": "ระบบตั้งลูกหนี้",
            "fullLabel": "ประมวลผลระบบตั้งลูกหนี้ประจำเดือน (MRP120)",
            "code": "MRP120",
            "href": "/service-center/mrp120"
          },
          {
            "id": "service_center-cat-3-item-3",
            "group": "ประจำเดือน",
            "label": "ระบบตั้งเจ้าหนี้",
            "fullLabel": "ประมวลผลระบบตั้งเจ้าหนี้ประจำเดือน (MRP130)",
            "code": "MRP130",
            "href": "/service-center/mrp130"
          },
          {
            "id": "service_center-cat-3-item-4",
            "group": "ประจำเดือน",
            "label": "ระบบโอนสินค้า",
            "fullLabel": "ประมวลผลระบบโอนสินค้าประจำเดือน (MRP140)",
            "code": "MRP140",
            "href": "/service-center/mrp140"
          }
        ]
      },
      {
        "id": "service_center-cat-4",
        "name": "รายงาน",
        "items": [
          {
            "id": "service_center-cat-4-item-1",
            "group": "ประจำวัน",
            "label": "รับเงินศูนย์บริการ",
            "fullLabel": "รายงานรับเงินศูนย์บริการประจำวัน (MRR210)",
            "code": "MRR210",
            "href": "/service-center/mrr210"
          },
          {
            "id": "service_center-cat-4-item-2",
            "group": "ประจำเดือน",
            "label": "เจ้าหนี้ศูนย์บริการ",
            "fullLabel": "รายงานเจ้าหนี้ศูนย์บริการประจำเดือน (MRR220)",
            "code": "MRR220",
            "href": "/service-center/mrr220"
          },
          {
            "id": "service_center-cat-4-item-3",
            "group": "ประจำเดือน",
            "label": "ต้นทุนค่าบริการ",
            "fullLabel": "รายงานต้นทุนค่าบริการประจำเดือน (MRR230)",
            "code": "MRR230",
            "href": "/service-center/mrr230"
          }
        ]
      }
    ]
  },
  {
    "number": 19,
    "id": "security",
    "name": "กำหนดสิทธิผู้ใช้โปรแกรม",
    "key": "security",
    "iconName": "ShieldCheck",
    "href": "/security",
    "categories": [
      {
        "id": "security-cat-1",
        "name": "บันทึกข้อมูล",
        "items": [
          {
            "id": "security-cat-1-item-1",
            "label": "บันทึกแฟ้มข้อมูลชุดรหัสโปรแกรมภายใต้ระบบงาน",
            "fullLabel": "บันทึกแฟ้มข้อมูลชุดรหัสโปรแกรมภายใต้ระบบงาน (AUTM01C)",
            "code": "AUTM01C",
            "href": "/security/autm01c"
          },
          {
            "id": "security-cat-1-item-2",
            "label": "บันทึกข้อมูลรหัสผู้ใช้งาน",
            "fullLabel": "บันทึกข้อมูลรหัสผู้ใช้งาน (AUT010C)",
            "code": "AUT010C",
            "href": "/security/aut010c"
          },
          {
            "id": "security-cat-1-item-3",
            "label": "บันทึกสิทธิการใช้ระบบงาน ภายใต้รหัสผู้ใช้",
            "fullLabel": "บันทึกสิทธิการใช้ระบบงาน ภายใต้รหัสผู้ใช้ (AUT020C)",
            "code": "AUT020C",
            "href": "/security/aut020c"
          },
          {
            "id": "security-cat-1-item-4",
            "label": "ลบข้อมูลรหัสผู้ใช้งาน",
            "fullLabel": "ลบข้อมูลรหัสผู้ใช้งาน  (AUT030C)",
            "code": "AUT030C",
            "href": "/security/aut030c"
          },
          {
            "id": "security-cat-1-item-5",
            "label": "บันทึกเปลี่ยนแปลง Password  ของรหัสผู้ใช้งาน",
            "fullLabel": "บันทึกเปลี่ยนแปลง Password  ของรหัสผู้ใช้งาน  (AUT040C)",
            "code": "AUT040C",
            "href": "/security/aut040c"
          },
          {
            "id": "security-cat-1-item-6",
            "label": "บันทึกสิทธิวงเงินการอนุมัติจ่าย ในระบบจ่ายเงิน",
            "fullLabel": "บันทึกสิทธิวงเงินการอนุมัติจ่าย ในระบบจ่ายเงิน (AUT050C)",
            "code": "AUT050C",
            "href": "/security/aut050c"
          },
          {
            "id": "security-cat-1-item-7",
            "label": "คัดลอกสิทธิการใช้ระบบงานของรหัสผู้ใช้ ให้แก่รหัสผู้ใช้คนอื่น",
            "fullLabel": "คัดลอกสิทธิการใช้ระบบงานของรหัสผู้ใช้ ให้แก่รหัสผู้ใช้คนอื่น (AUT060C)",
            "code": "AUT060C",
            "href": "/security/aut060c"
          }
        ]
      }
    ]
  },
  {
    "number": 20,
    "id": "kickback",
    "name": "ระบบเงินจ่ายคืน",
    "key": "kickback",
    "iconName": "Coins",
    "href": "/kickback",
    "hidden": false,
    "categories": [
      {
        "id": "kickback-cat-1",
        "name": "โอนและประมวลผลข้อมูล",
        "items": [
          { "id": "kickback-cat-1-item-1", "label": "โอนข้อมูลระบบเงินจ่ายคืนเข้าระบบ", "fullLabel": "โอนข้อมูลระบบเงินจ่ายคืนเข้าระบบ (KBP110)", "code": "KBP110", "href": "/kickback/kbp110" },
          { "id": "kickback-cat-1-item-2", "label": "บันทึก/แก้ไข ข้อมูลการโอนระบบเงินจ่ายคืน", "fullLabel": "บันทึก/แก้ไข ข้อมูลการโอนระบบเงินจ่ายคืน (KBM110)", "code": "KBM110", "href": "/kickback/kbm110" },
          { "id": "kickback-cat-1-item-3", "label": "รายงานตรวจสอบข้อมูลระบบก่อนประมวลผล", "fullLabel": "รายงานตรวจสอบข้อมูลระบบก่อนประมวลผล (KBR110)", "code": "KBR110", "href": "/kickback/kbr110" },
          { "id": "kickback-cat-1-item-4", "label": "ประมวลผลระบบเงินจ่ายคืนเข้าระบบตั้งลูกหนี้และระบบบัญชี", "fullLabel": "ประมวลผลระบบเงินจ่ายคืนเข้าระบบตั้งลูกหนี้และระบบบัญชี (KBP120)", "code": "KBP120", "href": "/kickback/kbp120" },
          { "id": "kickback-cat-1-item-5", "label": "รายงานยืนยันข้อมูลระบบหลังประมวลผล", "fullLabel": "รายงานยืนยันข้อมูลระบบหลังประมวลผล (KBR120)", "code": "KBR120", "href": "/kickback/kbr120" }
        ]
      },
      {
        "id": "kickback-cat-2",
        "name": "เอกสารใบแจ้งหนี้ ใบเสร็จ และการรับเงิน",
        "items": [
          { "id": "kickback-cat-2-item-1", "label": "บันทึก/แก้ไข ใบแจ้งหนี้/ใบส่งสินค้า", "fullLabel": "บันทึก/แก้ไข ใบแจ้งหนี้/ใบส่งสินค้า (KBM230)", "code": "KBM230", "href": "/kickback/kbm230" },
          { "id": "kickback-cat-2-item-2", "label": "บันทึก/แก้ไข ใบเสร็จรับเงิน", "fullLabel": "บันทึก/แก้ไข ใบเสร็จรับเงิน (KBM210)", "code": "KBM210", "href": "/kickback/kbm210" },
          { "id": "kickback-cat-2-item-3", "label": "รายงานประกอบใบเสร็จรับเงิน", "fullLabel": "รายงานประกอบใบเสร็จรับเงิน (KBR210)", "code": "KBR210", "href": "/kickback/kbr210" },
          { "id": "kickback-cat-2-item-4", "label": "บันทึก/แก้ไข การรับเงินอ้างใบเสร็จรับเงิน", "fullLabel": "บันทึก/แก้ไข การรับเงินอ้างใบเสร็จรับเงิน (KBM220)", "code": "KBM220", "href": "/kickback/kbm220" }
        ]
      },
      {
        "id": "kickback-cat-3",
        "name": "รายงานติดตามและเคลื่อนไหว",
        "items": [
          { "id": "kickback-cat-3-item-1", "label": "รายงานสถานะเงินจ่ายคืนคงค้าง", "fullLabel": "รายงานสถานะเงินจ่ายคืนคงค้าง (KBR310)", "code": "KBR310", "href": "/kickback/kbr310" },
          { "id": "kickback-cat-3-item-2", "label": "รายงานการเคลื่อนไหวของการรับเงิน", "fullLabel": "รายงานการเคลื่อนไหวของการรับเงิน (KBR320)", "code": "KBR320", "href": "/kickback/kbr320" }
        ]
      }
    ]
  },
  {
    "number": 21,
    "id": "ai_insights",
    "name": "ศูนย์วิเคราะห์ AI อัจฉริยะ",
    "key": "ai_insights",
    "iconName": "Sparkles",
    "href": "/ai-insights",
    "hidden": false,
    "categories": [
      {
        "id": "ai-cat-1",
        "name": "ต้นแบบวิเคราะห์ธุรกิจด้วย AI",
        "items": [
          { "id": "ai-cat-1-item-1", "label": "วิเคราะห์สต็อกค้าง (AI)", "fullLabel": "วิเคราะห์ความเสี่ยงสต็อกค้างและเงินทุนจม", "code": "AI-DS", "href": "/ai-insights?tab=dead-stock" },
          { "id": "ai-cat-1-item-2", "label": "พยากรณ์กระแสเงินสด", "fullLabel": "พยากรณ์กระแสเงินสด 90 วัน และตรวจจับความเสี่ยง", "code": "AI-CF", "href": "/ai-insights?tab=cashflow" },
          { "id": "ai-cat-1-item-3", "label": "แผน AI 3 ชั้น & งบ NIA", "fullLabel": "แผนแพลตฟอร์ม AI 3 ชั้น และงบประมาณ 75/25", "code": "AI-NIA", "href": "/ai-insights?tab=nia-plan" }
        ]
      }
    ]
  }
];
