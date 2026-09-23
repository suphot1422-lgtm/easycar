// ===================================================================
// AS/400 Program Specifications Database for all 18 Systems (271 Items)
// Generated from iszlib_source DSPF/PRTF/RPGLE/CLP Blueprints
// ===================================================================

export interface ProgramColumn {
  key: string
  label: string
  as400Field?: string
  align?: "left" | "center" | "right"
  width?: string
  format?: "text" | "amount" | "number" | "date" | "badge" | "status"
}

export interface ProgramFilter {
  key: string
  label: string
  type: "text" | "date" | "select" | "daterange"
  options?: { value: string; label: string }[]
}

export interface ProgramSpec {
  code: string
  systemNumber: number
  systemName: string
  systemKey: string
  category: string
  title: string
  fullTitle: string
  type: "DSPF" | "PRTF" | "CLP" | "INQUIRY"
  as400Table: string
  sourceMember?: string | null
  description: string
  columns: ProgramColumn[]
  filters?: ProgramFilter[]
  sortOptions?: { value: string; label: string }[]
  functionKeys: { key: string; label: string; action: string; variant?: "default" | "outline" | "destructive" }[]
}

export const AS400_PROGRAM_SPECS: Record<string, ProgramSpec> = {
  "ssm110c": {
    "code": "SSM110C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดข้อมูลรหัสพื้นฐานระบบ",
    "fullTitle": "กำหนดข้อมูลรหัสพื้นฐานระบบ (SSM110C)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM110S",
    "sourceMember": "SETSRC_members\\SSM110S.src",
    "description": "โปรแกรม กำหนดข้อมูลรหัสพื้นฐานระบบ ตาม Blueprint AS/400 (SSM110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm111c": {
    "code": "SSM111C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดเลขที่เริ่มต้นของเอกสาร",
    "fullTitle": "กำหนดเลขที่เริ่มต้นของเอกสาร (SSM111C)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM111S",
    "sourceMember": "SETSRC_members\\SSM111S.src",
    "description": "โปรแกรม กำหนดเลขที่เริ่มต้นของเอกสาร ตาม Blueprint AS/400 (SSM111C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm120c": {
    "code": "SSM120C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดรหัสและรายละเอียดเจ้าหนี้/ลูกหนี้",
    "fullTitle": "กำหนดรหัสและรายละเอียดเจ้าหนี้/ลูกหนี้ (SSM120C)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM120S",
    "sourceMember": "SETSRC_members\\SSM120S.src",
    "description": "โปรแกรม กำหนดรหัสและรายละเอียดเจ้าหนี้/ลูกหนี้ ตาม Blueprint AS/400 (SSM120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sys1_ssm120c": {
    "code": "SSM120C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดรหัสและชื่อของเจ้าหนี้",
    "fullTitle": "กำหนดรหัสและชื่อของเจ้าหนี้ (SSM120C)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM120S",
    "sourceMember": "SETSRC_members\\SSM120S.src",
    "description": "โปรแกรม กำหนดรหัสและชื่อของเจ้าหนี้ ตาม Blueprint AS/400 (SSM120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm130c": {
    "code": "SSM130C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดรหัสและชื่อของสินค้า",
    "fullTitle": "กำหนดรหัสและชื่อของสินค้า (SSM130C)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM130S",
    "sourceMember": "SETSRC_members\\SSM130S.src",
    "description": "โปรแกรม กำหนดรหัสและชื่อของสินค้า ตาม Blueprint AS/400 (SSM130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm160c": {
    "code": "SSM160C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดเป้าหมายของยอดขาย",
    "fullTitle": "กำหนดเป้าหมายของยอดขาย (SSM160C)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM160S",
    "sourceMember": "SETSRC_members\\SSM160S.src",
    "description": "โปรแกรม กำหนดเป้าหมายของยอดขาย ตาม Blueprint AS/400 (SSM160C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm170c": {
    "code": "SSM170C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดจำนวนของสินค้าคงเหลือต้นงวด",
    "fullTitle": "กำหนดจำนวนของสินค้าคงเหลือต้นงวด (SSM170C)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM170S",
    "sourceMember": "SETSRC_members\\SSM170S.src",
    "description": "โปรแกรม กำหนดจำนวนของสินค้าคงเหลือต้นงวด ตาม Blueprint AS/400 (SSM170C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm180c": {
    "code": "SSM180C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดรหัสและชื่อของชนิดงาน",
    "fullTitle": "กำหนดรหัสและชื่อของชนิดงาน (SSM180C)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM180S",
    "sourceMember": "SETSRC_members\\SSM180S.src",
    "description": "โปรแกรม กำหนดรหัสและชื่อของชนิดงาน ตาม Blueprint AS/400 (SSM180C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm200": {
    "code": "SSM200",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกรายละเอียดยอดลูกหนี้คงเหลือ",
    "fullTitle": "บันทึกรายละเอียดยอดลูกหนี้คงเหลือ (SSM200)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM200S",
    "sourceMember": "SETSRC_members\\SSM200S.src",
    "description": "โปรแกรม บันทึกรายละเอียดยอดลูกหนี้คงเหลือ ตาม Blueprint AS/400 (SSM200)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm210": {
    "code": "SSM210",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกรายละเอียดการรับเงินของลูกหนี้ต้นงวด",
    "fullTitle": "บันทึกรายละเอียดการรับเงินของลูกหนี้ต้นงวด (SSM210)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM210S",
    "sourceMember": "SETSRC_members\\SSM210S.src",
    "description": "โปรแกรม บันทึกรายละเอียดการรับเงินของลูกหนี้ต้นงวด ตาม Blueprint AS/400 (SSM210)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm220": {
    "code": "SSM220",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกรายละเอียดยอดเจ้าหนี้คงเหลือ",
    "fullTitle": "บันทึกรายละเอียดยอดเจ้าหนี้คงเหลือ (SSM220)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM220S",
    "sourceMember": "SETSRC_members\\SSM220S.src",
    "description": "โปรแกรม บันทึกรายละเอียดยอดเจ้าหนี้คงเหลือ ตาม Blueprint AS/400 (SSM220)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssm230": {
    "code": "SSM230",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกรายละเอียดการจ่ายเงินของเจ้าหนี้ต้นงวด",
    "fullTitle": "บันทึกรายละเอียดการจ่ายเงินของเจ้าหนี้ต้นงวด (SSM230)",
    "type": "DSPF",
    "as400Table": "iszdta.SSM230S",
    "sourceMember": "SETSRC_members\\SSM230S.src",
    "description": "โปรแกรม บันทึกรายละเอียดการจ่ายเงินของเจ้าหนี้ต้นงวด ตาม Blueprint AS/400 (SSM230)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssr110c": {
    "code": "SSR110C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานข้อมูลรหัสพื้นฐานของระบบ",
    "fullTitle": "รายงานข้อมูลรหัสพื้นฐานของระบบ (SSR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKCDE02",
    "sourceMember": "SETSRC_members\\SSR110S.src",
    "description": "โปรแกรม รายงานข้อมูลรหัสพื้นฐานของระบบ ตาม Blueprint AS/400 (SSR110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssr120": {
    "code": "SSR120",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานรหัสและชื่อของลูกหนี้",
    "fullTitle": "รายงานรหัสและชื่อของลูกหนี้ (SSR120)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKCM101",
    "sourceMember": "SETSRC_members\\SSR120S.src",
    "description": "โปรแกรม รายงานรหัสและชื่อของลูกหนี้ ตาม Blueprint AS/400 (SSR120)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssr140": {
    "code": "SSR140",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานรหัสและชื่อของเจ้าหนี้",
    "fullTitle": "รายงานรหัสและชื่อของเจ้าหนี้ (SSR140)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKVM102",
    "sourceMember": "SETSRC_members\\SSR140S.src",
    "description": "โปรแกรม รายงานรหัสและชื่อของเจ้าหนี้ ตาม Blueprint AS/400 (SSR140)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssr130": {
    "code": "SSR130",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานรหัสและชื่อของสินค้า",
    "fullTitle": "รายงานรหัสและชื่อของสินค้า (SSR130)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKPM151",
    "sourceMember": "SETSRC_members\\SSR130S.src",
    "description": "โปรแกรม รายงานรหัสและชื่อของสินค้า ตาม Blueprint AS/400 (SSR130)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssr160": {
    "code": "SSR160",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานเป้าหมายของยอดขาย",
    "fullTitle": "รายงานเป้าหมายของยอดขาย (SSR160)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKBG101",
    "sourceMember": "SETSRC_members\\SSR160S.src",
    "description": "โปรแกรม รายงานเป้าหมายของยอดขาย ตาม Blueprint AS/400 (SSR160)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr310c": {
    "code": "ICR310C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงาน สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า",
    "fullTitle": "รายงาน สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า (ICR310C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIM102",
    "sourceMember": "MONSRC_members\\ICR310S.src",
    "description": "โปรแกรม รายงาน สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า ตาม Blueprint AS/400 (ICR310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr210c": {
    "code": "ICR210C",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานสินค้าคงเหลือต้นงวด",
    "fullTitle": "รายงานสินค้าคงเหลือต้นงวด (ICR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIM156",
    "sourceMember": "INVSRC_members\\ICR210S.src",
    "description": "โปรแกรม รายงานสินค้าคงเหลือต้นงวด ตาม Blueprint AS/400 (ICR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssr180": {
    "code": "SSR180",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานรหัสและชื่อของชนิดงาน",
    "fullTitle": "รายงานรหัสและชื่อของชนิดงาน (SSR180)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSTY51",
    "sourceMember": "SETSRC_members\\SSR180S.src",
    "description": "โปรแกรม รายงานรหัสและชื่อของชนิดงาน ตาม Blueprint AS/400 (SSR180)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssr210": {
    "code": "SSR210",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานความเคลื่อนไหวระบบลูกหนี้",
    "fullTitle": "รายงานความเคลื่อนไหวระบบลูกหนี้ (SSR210)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM155",
    "sourceMember": "SETSRC_members\\SSR210S.src",
    "description": "โปรแกรม รายงานความเคลื่อนไหวระบบลูกหนี้ ตาม Blueprint AS/400 (SSR210)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "ssr230": {
    "code": "SSR230",
    "systemNumber": 1,
    "systemName": "กำหนดค่าเริ่มต้นระบบ",
    "systemKey": "setup",
    "category": "รายงาน",
    "title": "รายงานความเคลื่อนไหวระบบเจ้าหนี้",
    "fullTitle": "รายงานความเคลื่อนไหวระบบเจ้าหนี้ (SSR230)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKYM100",
    "sourceMember": "SETSRC_members\\SSR230S.src",
    "description": "โปรแกรม รายงานความเคลื่อนไหวระบบเจ้าหนี้ ตาม Blueprint AS/400 (SSR230)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog2_1": {
    "code": "PROG2_1",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "เปิดและพิมพ์ใบขอเสนอซื้อ",
    "fullTitle": "เปิดและพิมพ์ใบขอเสนอซื้อ",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม เปิดและพิมพ์ใบขอเสนอซื้อ ตาม Blueprint AS/400 (PROG2_1)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog2_2": {
    "code": "PROG2_2",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกและพิมพ์ใบสั่งซื้อ อ้างใบขอเสนอซื้อ",
    "fullTitle": "บันทึกและพิมพ์ใบสั่งซื้อ อ้างใบขอเสนอซื้อ",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม บันทึกและพิมพ์ใบสั่งซื้อ อ้างใบขอเสนอซื้อ ตาม Blueprint AS/400 (PROG2_2)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm110": {
    "code": "APM110",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกและพิมพ์ใบสั่งซื้อ ไม่อ้างใบขอเสนอซื้อ",
    "fullTitle": "บันทึกและพิมพ์ใบสั่งซื้อ ไม่อ้างใบขอเสนอซื้อ (APM110)",
    "type": "DSPF",
    "as400Table": "iszdta.APM110S",
    "sourceMember": "PURSRC_members\\APM110S.src",
    "description": "โปรแกรม บันทึกและพิมพ์ใบสั่งซื้อ ไม่อ้างใบขอเสนอซื้อ ตาม Blueprint AS/400 (APM110)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm120": {
    "code": "APM120",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "พิมพ์ใหม่หรือยกเลิกใบสั่งซื้อสินค้า",
    "fullTitle": "พิมพ์ใหม่หรือยกเลิกใบสั่งซื้อสินค้า (APM120)",
    "type": "DSPF",
    "as400Table": "iszdta.APM120S",
    "sourceMember": "PURSRC_members\\APM120S.src",
    "description": "โปรแกรม พิมพ์ใหม่หรือยกเลิกใบสั่งซื้อสินค้า ตาม Blueprint AS/400 (APM120)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm130": {
    "code": "APM130",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกและพิมพ์ใบรับสินค้า อ้างถึงใบสั่งซื้อ",
    "fullTitle": "บันทึกและพิมพ์ใบรับสินค้า อ้างถึงใบสั่งซื้อ (APM130)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKOM4",
    "sourceMember": "PURSRC_members\\APM130S.src",
    "description": "โปรแกรม บันทึกและพิมพ์ใบรับสินค้า อ้างถึงใบสั่งซื้อ ตาม Blueprint AS/400 (APM130)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ PO",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "rcv_no",
            "label": "เลขที่ใบรับของ",
            "as400Field": "RCVNO",
            "format": "text"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "warehouse",
            "label": "คลังรับสินค้า",
            "as400Field": "WHOM3",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "rcv_qty",
            "label": "รับแล้ว",
            "as400Field": "RCVOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "bal_qty",
            "label": "คงค้าง",
            "as400Field": "BALOM3",
            "format": "number",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm140": {
    "code": "APM140",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกและพิมพ์ใบรับสินค้าไม่อ้างใบสั่งซื้อ",
    "fullTitle": "บันทึกและพิมพ์ใบรับสินค้าไม่อ้างใบสั่งซื้อ (APM140)",
    "type": "DSPF",
    "as400Table": "iszdta.APM140S",
    "sourceMember": "PURSRC_members\\APM140S.src",
    "description": "โปรแกรม บันทึกและพิมพ์ใบรับสินค้าไม่อ้างใบสั่งซื้อ ตาม Blueprint AS/400 (APM140)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm150": {
    "code": "APM150",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข ใบเดบิตโน้ต/ใบเครดิตโน้ต",
    "fullTitle": "บันทึก/แก้ไข ใบเดบิตโน้ต/ใบเครดิตโน้ต (APM150)",
    "type": "DSPF",
    "as400Table": "iszdta.APM150S",
    "sourceMember": "PURSRC_members\\APM150S.src",
    "description": "โปรแกรม บันทึก/แก้ไข ใบเดบิตโน้ต/ใบเครดิตโน้ต ตาม Blueprint AS/400 (APM150)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เดบิตโน้ต",
            "as400Field": "DOCNO",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่เอกสาร",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDNO",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้",
            "format": "text"
        },
        {
            "key": "inv_ref",
            "label": "อ้างถึงใบกำกับ",
            "as400Field": "INVREF",
            "format": "text"
        },
        {
            "key": "type",
            "label": "ประเภท",
            "as400Field": "DNTYPE",
            "format": "badge"
        },
        {
            "key": "vat",
            "label": "ภาษี 7% (VAT)",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm135": {
    "code": "APM135",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "เลือกใบสั่งซื้อ เพื่อรับรถยนตร์เข้าโกดัง GD1",
    "fullTitle": "เลือกใบสั่งซื้อ เพื่อรับรถยนตร์เข้าโกดัง GD1 (APM135)",
    "type": "DSPF",
    "as400Table": "iszdta.APM135S",
    "sourceMember": "PURSRC_members\\APM135S.src",
    "description": "โปรแกรม เลือกใบสั่งซื้อ เพื่อรับรถยนตร์เข้าโกดัง GD1 ตาม Blueprint AS/400 (APM135)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm136": {
    "code": "APM136",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "เลือกใบสั่งซื้อประเภทค่าพ่นกันสนิม/ค่าล้างรถ",
    "fullTitle": "เลือกใบสั่งซื้อประเภทค่าพ่นกันสนิม/ค่าล้างรถ  (APM136)",
    "type": "DSPF",
    "as400Table": "iszdta.APM136S",
    "sourceMember": "PURSRC_members\\APM136S.src",
    "description": "โปรแกรม เลือกใบสั่งซื้อประเภทค่าพ่นกันสนิม/ค่าล้างรถ ตาม Blueprint AS/400 (APM136)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm170": {
    "code": "APM170",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "บันทึกข้อมูล",
    "title": "ปล่อยใบกำกับภาษี ตามวงเงิน เพื่อทำจ่าย",
    "fullTitle": "ปล่อยใบกำกับภาษี ตามวงเงิน เพื่อทำจ่าย (APM170)",
    "type": "DSPF",
    "as400Table": "iszdta.APM170S",
    "sourceMember": "PURSRC_members\\APM170S.src",
    "description": "โปรแกรม ปล่อยใบกำกับภาษี ตามวงเงิน เพื่อทำจ่าย ตาม Blueprint AS/400 (APM170)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "app110c": {
    "code": "APP110C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "ประมวลผล",
    "title": "รายการรับสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์จัดซื้อ",
    "fullTitle": "รายการรับสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์จัดซื้อ (APP110C)",
    "type": "CLP",
    "as400Table": "iszdta.BIKPT156",
    "sourceMember": "RECSRC_members\\APP110.src",
    "description": "โปรแกรม รายการรับสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์จัดซื้อ ตาม Blueprint AS/400 (APP110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "pur110c": {
    "code": "PUR110C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน",
    "fullTitle": "รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน (PUR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOT353",
    "sourceMember": "DAYSRC_members\\PUR110S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน ตาม Blueprint AS/400 (PUR110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "pur120c": {
    "code": "PUR120C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบเจ้าหนี้",
    "fullTitle": "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบเจ้าหนี้ (PUR120C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKPT159",
    "sourceMember": "DAYSRC_members\\PUR120S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบเจ้าหนี้ ตาม Blueprint AS/400 (PUR120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "pur130c": {
    "code": "PUR130C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบใบกำกับภาษีประจำวัน",
    "fullTitle": "รายงาน ตรวจสอบใบกำกับภาษีประจำวัน  (PUR130C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKPT166",
    "sourceMember": "DAYSRC_members\\PUR130S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบใบกำกับภาษีประจำวัน ตาม Blueprint AS/400 (PUR130C)",
    "columns": [
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHCODE",
            "format": "text"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDNO",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าสินค้า",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat",
            "label": "ภาษี 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "pur140c": {
    "code": "PUR140C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบใบรับสินค้าประจำวัน",
    "fullTitle": "รายงาน ตรวจสอบใบรับสินค้าประจำวัน  (PUR140C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKPT163",
    "sourceMember": "DAYSRC_members\\PUR140S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบใบรับสินค้าประจำวัน ตาม Blueprint AS/400 (PUR140C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "pur210c": {
    "code": "PUR210C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงาน",
    "title": "รายงานใบสั่งซื้อคงค้าง",
    "fullTitle": "รายงานใบสั่งซื้อคงค้าง (PUR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM353",
    "sourceMember": "PURSRC_members\\PUR210S.src",
    "description": "โปรแกรม รายงานใบสั่งซื้อคงค้าง ตาม Blueprint AS/400 (PUR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "pur220c": {
    "code": "PUR220C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงาน",
    "title": "รายงานการรับสินค้าตามใบสั่งซื้อ",
    "fullTitle": "รายงานการรับสินค้าตามใบสั่งซื้อ (PUR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM353",
    "sourceMember": "PURSRC_members\\PUR220S.src",
    "description": "โปรแกรม รายงานการรับสินค้าตามใบสั่งซื้อ ตาม Blueprint AS/400 (PUR220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "pur230c": {
    "code": "PUR230C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงาน",
    "title": "รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน",
    "fullTitle": "รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน (PUR230C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM3",
    "sourceMember": "PURSRC_members\\PUR230S.src",
    "description": "โปรแกรม รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน (Purchase Order Outstanding By Ship Date) ตาม Blueprint AS/400 (PUR230C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "ship_date",
            "label": "กำหนดส่งสินค้า",
            "as400Field": "SDTOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขตัวถัง/เครื่อง",
            "as400Field": "STYOM3",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QO1OM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "balance_qty",
            "label": "ค้างส่งมอบ",
            "as400Field": "QR1OM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "UC1OM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "มูลค่าคงค้าง",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        }
    ]
  },
  "prog2_18": {
    "code": "PROG2_18",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงาน",
    "title": "รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน",
    "fullTitle": "รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน ตาม Blueprint AS/400 (PROG2_18)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "vtq120c": {
    "code": "VTQ120C",
    "systemNumber": 2,
    "systemName": "ระบบจัดซื้อและรับสินค้า",
    "systemKey": "purchasing",
    "category": "รายงาน",
    "title": "สอบถามข้อมูลระบบจัดซื้อ/รับสินค้า",
    "fullTitle": "สอบถามข้อมูลระบบจัดซื้อ/รับสินค้า (VTQ120C)",
    "type": "INQUIRY",
    "as400Table": "iszdta.VTQ120S",
    "sourceMember": "PURSRC_members\\VTQ120S.src",
    "description": "โปรแกรม สอบถามข้อมูลระบบจัดซื้อ/รับสินค้า ตาม Blueprint AS/400 (VTQ120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบสั่งซื้อ",
            "as400Field": "ORDOM3",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEOM3",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสผู้ขาย",
            "as400Field": "VNOOM3",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อผู้จำหน่าย/เจ้าหนี้",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "PRDOM3",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า/วัตถุดิบ",
            "format": "text"
        },
        {
            "key": "order_qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYOM3",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคา/หน่วย",
            "as400Field": "PRIOM3",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTOM3",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm260c": {
    "code": "APM260C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "จัดทำใบอนุมัติการจ่ายเงิน",
    "fullTitle": "จัดทำใบอนุมัติการจ่ายเงิน (APM260C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM260S",
    "sourceMember": "PURSRC_members\\APM260S.src",
    "description": "โปรแกรม จัดทำใบอนุมัติการจ่ายเงิน ตาม Blueprint AS/400 (APM260C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm180c": {
    "code": "APM180C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่",
    "fullTitle": "เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่ (APM180C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM180S",
    "sourceMember": "PURSRC_members\\APM180S.src",
    "description": "โปรแกรม เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่ ตาม Blueprint AS/400 (APM180C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm190c": {
    "code": "APM190C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "จัดทำเอกสารใบอนุม้ตืจ่าย ที่ผ่านแล้ว",
    "fullTitle": "จัดทำเอกสารใบอนุม้ตืจ่าย ที่ผ่านแล้ว (APM190C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM190S",
    "sourceMember": "PURSRC_members\\APM190S.src",
    "description": "โปรแกรม จัดทำเอกสารใบอนุม้ตืจ่าย ที่ผ่านแล้ว ตาม Blueprint AS/400 (APM190C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm195c": {
    "code": "APM195C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคารแล้ว",
    "fullTitle": "เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคารแล้ว (APM195C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM195S",
    "sourceMember": "PURSRC_members\\APM195S.src",
    "description": "โปรแกรม เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคารแล้ว ตาม Blueprint AS/400 (APM195C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm270c": {
    "code": "APM270C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "จัดทำใบจ่ายเงินอ้างถึงใบอนุมัติ",
    "fullTitle": "จัดทำใบจ่ายเงินอ้างถึงใบอนุมัติ (APM270C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM270S",
    "sourceMember": "PURSRC_members\\APM270S.src",
    "description": "โปรแกรม จัดทำใบจ่ายเงินอ้างถึงใบอนุมัติ ตาม Blueprint AS/400 (APM270C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm210c": {
    "code": "APM210C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "จัดทำใบจ่ายเงินสด",
    "fullTitle": "จัดทำใบจ่ายเงินสด (APM210C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM210S",
    "sourceMember": "PURSRC_members\\APM210S.src",
    "description": "โปรแกรม จัดทำใบจ่ายเงินสด ตาม Blueprint AS/400 (APM210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm280c": {
    "code": "APM280C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "จัดทำการโอนเงินระหว่างธนาคาร",
    "fullTitle": "จัดทำการโอนเงินระหว่างธนาคาร (APM280C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM280S",
    "sourceMember": "PURSRC_members\\APM280S.src",
    "description": "โปรแกรม จัดทำการโอนเงินระหว่างธนาคาร ตาม Blueprint AS/400 (APM280C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "app210c": {
    "code": "APP210C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "ตัดเช็คที่ถึงกำหนดขึ้นเงินกับธนาคาร",
    "fullTitle": "ตัดเช็คที่ถึงกำหนดขึ้นเงินกับธนาคาร (APP210C)",
    "type": "CLP",
    "as400Table": "iszdta.APP210S",
    "sourceMember": "PURSRC_members\\APP210S.src",
    "description": "โปรแกรม ตัดเช็คที่ถึงกำหนดขึ้นเงินกับธนาคาร ตาม Blueprint AS/400 (APP210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm240c": {
    "code": "APM240C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "บันทึกข้อมูล",
    "title": "ทำการเปลี่ยนหรือแลกเช็ด",
    "fullTitle": "ทำการเปลี่ยนหรือแลกเช็ด (APM240C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM240S",
    "sourceMember": "PURSRC_members\\APM240S.src",
    "description": "โปรแกรม ทำการเปลี่ยนหรือแลกเช็ด ตาม Blueprint AS/400 (APM240C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr220c": {
    "code": "APR220C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบใบขออนุมัติจ่ายประจำวัน",
    "fullTitle": "รายงาน ตรวจสอบใบขออนุมัติจ่ายประจำวัน (APR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRT351",
    "sourceMember": "PURSRC_members\\APR220S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบใบขออนุมัติจ่ายประจำวัน ตาม Blueprint AS/400 (APR220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr200c": {
    "code": "APR200C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบเอกสารอ้างอิงประจำวัน",
    "fullTitle": "รายงาน ตรวจสอบเอกสารอ้างอิงประจำวัน (APR200C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRT802",
    "sourceMember": "PURSRC_members\\APR200S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบเอกสารอ้างอิงประจำวัน ตาม Blueprint AS/400 (APR200C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr210c": {
    "code": "APR210C",
    "systemNumber": 3,
    "systemName": "ระบบตั้งเบิกและจ่ายเงิน",
    "systemKey": "payment_disbursement",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบการจ่ายเงินประจำว่ัน",
    "fullTitle": "รายงาน ตรวจสอบการจ่ายเงินประจำว่ัน (APR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRT102",
    "sourceMember": "PURSRC_members\\APR210S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบการจ่ายเงินประจำว่ัน ตาม Blueprint AS/400 (APR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่ใบอนุมัติจ่าย",
            "as400Field": "DOCAP1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ขออนุมัติ",
            "as400Field": "DTEAP1",
            "format": "date"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDAP1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้/ผู้รับเงิน",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทจ่าย",
            "as400Field": "TYPAP1",
            "format": "badge"
        },
        {
            "key": "bank_code",
            "label": "ธนาคาร",
            "as400Field": "BNKAP1",
            "format": "text"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQAP1",
            "format": "text"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินอนุมัติจ่าย",
            "as400Field": "AMTAP1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr310c": {
    "code": "APR310C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "รายงาน",
    "title": "รายงานเจ้าหนี้คงค้าง",
    "fullTitle": "รายงานเจ้าหนี้คงค้าง (APR310C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKYM162",
    "sourceMember": "APSRC_members\\APR310S.src",
    "description": "โปรแกรม รายงานเจ้าหนี้คงค้าง ตาม Blueprint AS/400 (APR310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr320c": {
    "code": "APR320C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "รายงาน",
    "title": "รายงานเช็ดลงวันที่ล่วงหน้าคงค้าง",
    "fullTitle": "รายงานเช็ดลงวันที่ล่วงหน้าคงค้าง (APR320C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKYM173",
    "sourceMember": "APSRC_members\\APR320S.src",
    "description": "โปรแกรม รายงานเช็ดลงวันที่ล่วงหน้าคงค้าง ตาม Blueprint AS/400 (APR320C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr330c": {
    "code": "APR330C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "รายงาน",
    "title": "รายงานวิเคราะห์อายุเจ้าหนี้",
    "fullTitle": "รายงานวิเคราะห์อายุเจ้าหนี้ (APR330C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKYM171",
    "sourceMember": "APSRC_members\\APR330S.src",
    "description": "โปรแกรม รายงานวิเคราะห์อายุเจ้าหนี้ ตาม Blueprint AS/400 (APR330C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr340c": {
    "code": "APR340C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "รายงาน",
    "title": "รายงานแสดงรายละเอียดวิเคราะห์อายุเจ้าหนี้",
    "fullTitle": "รายงานแสดงรายละเอียดวิเคราะห์อายุเจ้าหนี้ (APR340C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKYM172",
    "sourceMember": "APSRC_members\\APR340S.src",
    "description": "โปรแกรม รายงานแสดงรายละเอียดวิเคราะห์อายุเจ้าหนี้ ตาม Blueprint AS/400 (APR340C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr350c": {
    "code": "APR350C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "รายงาน",
    "title": "รายงานรายละเอียดดความเคลื่อนไหวเจ้าหนี้",
    "fullTitle": "รายงานรายละเอียดดความเคลื่อนไหวเจ้าหนี้ (APR350C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKYM170",
    "sourceMember": "APSRC_members\\APR350S.src",
    "description": "โปรแกรม รายงานรายละเอียดดความเคลื่อนไหวเจ้าหนี้ ตาม Blueprint AS/400 (APR350C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr360c": {
    "code": "APR360C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "รายงาน",
    "title": "รายงานสรุปความเคลื่อนไหวเจ้าหนี้",
    "fullTitle": "รายงานสรุปความเคลื่อนไหวเจ้าหนี้ (APR360C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKYM3",
    "sourceMember": "APSRC_members\\APR360S.src",
    "description": "โปรแกรม รายงานสรุปความเคลื่อนไหวเจ้าหนี้ ตาม Blueprint AS/400 (APR360C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr380c": {
    "code": "APR380C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "รายงาน",
    "title": "รายงานใบอนุมัติคงค้าง",
    "fullTitle": "รายงานใบอนุมัติคงค้าง (APR380C)",
    "type": "PRTF",
    "as400Table": "iszdta.RT1WRK01",
    "sourceMember": "APSRC_members\\APR380S.src",
    "description": "โปรแกรม รายงานใบอนุมัติคงค้าง ตาม Blueprint AS/400 (APR380C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr370c": {
    "code": "APR370C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "รายงาน",
    "title": "รายงานความเคลื่อนไหวใบอนุมัติ",
    "fullTitle": "รายงานความเคลื่อนไหวใบอนุมัติ (APR370C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRT310",
    "sourceMember": "APSRC_members\\APR370S.src",
    "description": "โปรแกรม รายงานความเคลื่อนไหวใบอนุมัติ ตาม Blueprint AS/400 (APR370C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apq110c": {
    "code": "APQ110C",
    "systemNumber": 4,
    "systemName": "ระบบเจ้าหนี้การค้า",
    "systemKey": "ap",
    "category": "สอบถามข้อมูล",
    "title": "สอบถามข้อมูลระบบเจ้าหนี้",
    "fullTitle": "สอบถามข้อมูลระบบเจ้าหนี้ (APQ110C)",
    "type": "INQUIRY",
    "as400Table": "iszdta.APQ110S",
    "sourceMember": "APSRC_members\\APQ110S.src",
    "description": "โปรแกรม สอบถามข้อมูลระบบเจ้าหนี้ ตาม Blueprint AS/400 (APQ110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "vendor_code",
            "label": "รหัสเจ้าหนี้",
            "as400Field": "VNDOM1",
            "format": "text"
        },
        {
            "key": "vendor_name",
            "label": "ชื่อเจ้าหนี้การค้า",
            "as400Field": "TNOM1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVOM1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "INVDTE",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEDTE",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "INVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALOM1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par110c": {
    "code": "PAR110C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานการรับสินค้ารายวัน",
    "fullTitle": "รายงานการรับสินค้ารายวัน (PAR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMP354",
    "sourceMember": "RECSRC_members\\PAR110S.src",
    "description": "โปรแกรม รายงานการรับสินค้ารายวัน ตาม Blueprint AS/400 (PAR110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par120c": {
    "code": "PAR120C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสเจ้าหนี้",
    "fullTitle": "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสเจ้าหนี้ (PAR120C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMP157",
    "sourceMember": "RECSRC_members\\PAR120S.src",
    "description": "โปรแกรม รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสเจ้าหนี้ ตาม Blueprint AS/400 (PAR120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par130c": {
    "code": "PAR130C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสสินค้า",
    "fullTitle": "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสสินค้า (PAR130C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMP156",
    "sourceMember": "RECSRC_members\\PAR130S.src",
    "description": "โปรแกรม รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสสินค้า ตาม Blueprint AS/400 (PAR130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par140c": {
    "code": "PAR140C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสเจ้าหนี้และรหัสสินค้า",
    "fullTitle": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสเจ้าหนี้และรหัสสินค้า (PAR140C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMP157",
    "sourceMember": "RECSRC_members\\PAR140S.src",
    "description": "โปรแกรม รายงานยอดรับสินค้าต่อปี ภายใต้รหัสเจ้าหนี้และรหัสสินค้า ตาม Blueprint AS/400 (PAR140C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par150c": {
    "code": "PAR150C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสสินค้า",
    "fullTitle": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสสินค้า (PAR150C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMP153",
    "sourceMember": "RECSRC_members\\PAR150S.src",
    "description": "โปรแกรม รายงานยอดรับสินค้าต่อปี ภายใต้รหัสสินค้า ตาม Blueprint AS/400 (PAR150C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par160c": {
    "code": "PAR160C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสงาน",
    "fullTitle": "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสงาน (PAR160C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMP154",
    "sourceMember": "RECSRC_members\\PAR160S.src",
    "description": "โปรแกรม รายงานยอดรับสินค้าต่อปี ภายใต้รหัสงาน ตาม Blueprint AS/400 (PAR160C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par170c": {
    "code": "PAR170C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานวิเคราะห์อันดับยอดรับสินค้า",
    "fullTitle": "รายงานวิเคราะห์อันดับยอดรับสินค้า (PAR170C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKPW151",
    "sourceMember": "RECSRC_members\\PAR170S.src",
    "description": "โปรแกรม รายงานวิเคราะห์อันดับยอดรับสินค้า ตาม Blueprint AS/400 (PAR170C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par180c": {
    "code": "PAR180C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานประวัติการส่งสินค้า เทียบจากวันสั่ง",
    "fullTitle": "รายงานประวัติการส่งสินค้า เทียบจากวันสั่ง (PAR180C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMP451",
    "sourceMember": "RECSRC_members\\PAR180S.src",
    "description": "โปรแกรม รายงานประวัติการส่งสินค้า เทียบจากวันสั่ง ตาม Blueprint AS/400 (PAR180C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "par190c": {
    "code": "PAR190C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "รายงาน",
    "title": "รายงานประวัติการส่งคืนสินค้า",
    "fullTitle": "รายงานประวัติการส่งคืนสินค้า (PAR190C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม รายงานประวัติการส่งคืนสินค้า ตาม Blueprint AS/400 (PAR190C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "paq110c": {
    "code": "PAQ110C",
    "systemNumber": 5,
    "systemName": "ระบบวิเคราะห์จัดซื้อ",
    "systemKey": "purchase_analysis",
    "category": "สอบถามข้อมูล",
    "title": "สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า",
    "fullTitle": "สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า (PAQ110C)",
    "type": "INQUIRY",
    "as400Table": "iszdta.PAQ110S",
    "sourceMember": "RECSRC_members\\PAQ110S.src",
    "description": "โปรแกรม สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า ตาม Blueprint AS/400 (PAQ110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icm210c": {
    "code": "ICM210C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม",
    "fullTitle": "บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม (ICM210C)",
    "type": "DSPF",
    "as400Table": "iszdta.ICM210S",
    "sourceMember": "INVSRC_members\\ICM210S.src",
    "description": "โปรแกรม บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม ตาม Blueprint AS/400 (ICM210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog6_2": {
    "code": "PROG6_2",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข",
    "fullTitle": "บันทึก/แก้ไข",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม บันทึก/แก้ไข ตาม Blueprint AS/400 (PROG6_2)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icm270c": {
    "code": "ICM270C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "บันทึกข้อมูล",
    "title": "ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท",
    "fullTitle": "ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท (ICM270C)",
    "type": "DSPF",
    "as400Table": "iszdta.ICM270S",
    "sourceMember": "INVSRC_members\\ICM270S.src",
    "description": "โปรแกรม ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท ตาม Blueprint AS/400 (ICM270C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icm250c": {
    "code": "ICM250C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "บันทึกข้อมูล",
    "title": "ขั้นตอนการโอนออกสินค้า ระหว่างสาขา",
    "fullTitle": "ขั้นตอนการโอนออกสินค้า ระหว่างสาขา (ICM250C)",
    "type": "DSPF",
    "as400Table": "iszdta.ICM250S",
    "sourceMember": "INVSRC_members\\ICM250S.src",
    "description": "โปรแกรม ขั้นตอนการโอนออกสินค้า ระหว่างสาขา ตาม Blueprint AS/400 (ICM250C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icm260c": {
    "code": "ICM260C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "บันทึกข้อมูล",
    "title": "ขั้นตอนการโอนรับสินค้า ระหว่างสาขา",
    "fullTitle": "ขั้นตอนการโอนรับสินค้า ระหว่างสาขา (ICM260C)",
    "type": "DSPF",
    "as400Table": "iszdta.ICM260S",
    "sourceMember": "INVSRC_members\\ICM260S.src",
    "description": "โปรแกรม ขั้นตอนการโอนรับสินค้า ระหว่างสาขา ตาม Blueprint AS/400 (ICM260C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icm110c": {
    "code": "ICM110C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "บันทึกข้อมูล",
    "title": "ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง",
    "fullTitle": "ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง (ICM110C)",
    "type": "DSPF",
    "as400Table": "iszdta.ICM110S",
    "sourceMember": "INVSRC_members\\ICM110S.src",
    "description": "โปรแกรม ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง ตาม Blueprint AS/400 (ICM110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr110c": {
    "code": "ICR110C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "บันทึกข้อมูล",
    "title": "พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า",
    "fullTitle": "พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า (ICR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIT251",
    "sourceMember": "INVSRC_members\\ICR110S.src",
    "description": "โปรแกรม พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า ตาม Blueprint AS/400 (ICR110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sys6_icr210c": {
    "code": "ICR210C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงาน",
    "title": "รายงานสินค้าคงเหลือ",
    "fullTitle": "รายงานสินค้าคงเหลือ (ICR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIM156",
    "sourceMember": "INVSRC_members\\ICR210S.src",
    "description": "โปรแกรม รายงานสินค้าคงเหลือ ตาม Blueprint AS/400 (ICR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr230c": {
    "code": "ICR230C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงาน",
    "title": "รายงานความเคลื่อนไหวสินค้าประจำเดือน",
    "fullTitle": "รายงานความเคลื่อนไหวสินค้าประจำเดือน (ICR230C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIM260",
    "sourceMember": "INVSRC_members\\ICR230S.src",
    "description": "โปรแกรม รายงานความเคลื่อนไหวสินค้าประจำเดือน ตาม Blueprint AS/400 (ICR230C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr220c": {
    "code": "ICR220C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงาน",
    "title": "รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน",
    "fullTitle": "รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน (ICR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIM257",
    "sourceMember": "INVSRC_members\\ICR220S.src",
    "description": "โปรแกรม รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน ตาม Blueprint AS/400 (ICR220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr240c": {
    "code": "ICR240C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงาน",
    "title": "รายงานการเบิกใช้วัตถุดิบภายใต้รหัสงาน",
    "fullTitle": "รายงานการเบิกใช้วัตถุดิบภายใต้รหัสงาน (ICR240C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIS152",
    "sourceMember": "INVSRC_members\\ICR240S.src",
    "description": "โปรแกรม รายงานการเบิกใช้วัตถุดิบภายใต้รหัสงาน ตาม Blueprint AS/400 (ICR240C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr250c": {
    "code": "ICR250C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงาน",
    "title": "รายงานวิเคราะห์อายุสินค้าคงคลัง",
    "fullTitle": "รายงานวิเคราะห์อายุสินค้าคงคลัง (ICR250C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIM355",
    "sourceMember": "INVSRC_members\\ICR250S.src",
    "description": "โปรแกรม รายงานวิเคราะห์อายุสินค้าคงคลัง ตาม Blueprint AS/400 (ICR250C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr260c": {
    "code": "ICR260C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงาน",
    "title": "รายงานสินค้าคงเหลือปลายงวดต่อปี",
    "fullTitle": "รายงานสินค้าคงเหลือปลายงวดต่อปี (ICR260C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIM653",
    "sourceMember": "INVSRC_members\\ICR260S.src",
    "description": "โปรแกรม รายงานสินค้าคงเหลือปลายงวดต่อปี ตาม Blueprint AS/400 (ICR260C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr270c": {
    "code": "ICR270C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงาน",
    "title": "รายงานยอดรับและเบิกวัตถุดิบประจำเดือน",
    "fullTitle": "รายงานยอดรับและเบิกวัตถุดิบประจำเดือน (ICR270C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIM751",
    "sourceMember": "INVSRC_members\\ICR270S.src",
    "description": "โปรแกรม รายงานยอดรับและเบิกวัตถุดิบประจำเดือน ตาม Blueprint AS/400 (ICR270C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icq110c": {
    "code": "ICQ110C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "สอบถามข้อมูล",
    "title": "สอบถามข้อมูลระบบสินค้าคงคลัง",
    "fullTitle": "สอบถามข้อมูลระบบสินค้าคงคลัง (ICQ110C)",
    "type": "INQUIRY",
    "as400Table": "iszdta.ICQ110S",
    "sourceMember": "INVSRC_members\\ICQ110S.src",
    "description": "โปรแกรม สอบถามข้อมูลระบบสินค้าคงคลัง ตาม Blueprint AS/400 (ICQ110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr130c": {
    "code": "ICR130C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า",
    "fullTitle": "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า (ICR130C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKIT252",
    "sourceMember": "DAYSRC_members\\ICR130S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า ตาม Blueprint AS/400 (ICR130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "icr120c": {
    "code": "ICR120C",
    "systemNumber": 6,
    "systemName": "ระบบสินค้าคงคลัง",
    "systemKey": "inventory",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า",
    "fullTitle": "รายงาน ค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (ICR120C)",
    "type": "PRTF",
    "as400Table": "iszdta.IM202198",
    "sourceMember": "DAYSRC_members\\ICR120S.src",
    "description": "โปรแกรม รายงาน ค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า ตาม Blueprint AS/400 (ICR120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่เอกสาร",
            "as400Field": "DOCIC1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DTEIC1",
            "format": "date"
        },
        {
            "key": "warehouse",
            "label": "คลังสินค้า",
            "as400Field": "WHIC1",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า/อะไหล่",
            "as400Field": "ITMIC1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "unit",
            "label": "หน่วยนับ",
            "as400Field": "UNTIC1",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTYIC1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_cost",
            "label": "ต้นทุน/หน่วย",
            "as400Field": "CSTIC1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_cost",
            "label": "มูลค่ารวม",
            "as400Field": "TOTIC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm110c": {
    "code": "CRM110C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกรหัสลูกค้า",
    "title": "บันทึก/แก้ไข ประวัติลูกค้า",
    "fullTitle": "บันทึก/แก้ไข ประวัติลูกค้า (CRM110C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM110S",
    "sourceMember": "CARSRC_members\\CRM110S.src",
    "description": "โปรแกรม บันทึก/แก้ไข ประวัติลูกค้า ตาม Blueprint AS/400 (CRM110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm120c": {
    "code": "CRM120C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกรหัสลูกค้า",
    "title": "บันทึก/แก้ไข ประวัติผู้ค้ำประกัน",
    "fullTitle": "บันทึก/แก้ไข ประวัติผู้ค้ำประกัน  (CRM120C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM120S",
    "sourceMember": "CARSRC_members\\CRM120S.src",
    "description": "โปรแกรม บันทึก/แก้ไข ประวัติผู้ค้ำประกัน ตาม Blueprint AS/400 (CRM120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm130c": {
    "code": "CRM130C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกรหัสลูกค้า",
    "title": "บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์",
    "fullTitle": "บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์ (CRM130C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM130S",
    "sourceMember": "CARSRC_members\\CRM130S.src",
    "description": "โปรแกรม บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์ ตาม Blueprint AS/400 (CRM130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr110c": {
    "code": "CRR110C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกรหัสลูกค้า",
    "title": "รายงาน รายละเอียดประวัติลูกค้า",
    "fullTitle": "รายงาน รายละเอียดประวัติลูกค้า (CRR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMAS51",
    "sourceMember": "CARSRC_members\\CRR110S.src",
    "description": "โปรแกรม รายงาน รายละเอียดประวัติลูกค้า ตาม Blueprint AS/400 (CRR110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr120c": {
    "code": "CRR120C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกรหัสลูกค้า",
    "title": "รายงาน รายละเอียดประวัติผู้ค้ำประกัน",
    "fullTitle": "รายงาน รายละเอียดประวัติผู้ค้ำประกัน (CRR120C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMS152",
    "sourceMember": "CARSRC_members\\CRR120S.src",
    "description": "โปรแกรม รายงาน รายละเอียดประวัติผู้ค้ำประกัน ตาม Blueprint AS/400 (CRR120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr130c": {
    "code": "CRR130C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกรหัสลูกค้า",
    "title": "รายงาน สถานะลูกค้า แยกตามประเภท",
    "fullTitle": "รายงาน สถานะลูกค้า แยกตามประเภท  (CRR130C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKMAS52",
    "sourceMember": "CARSRC_members\\CRR130S.src",
    "description": "โปรแกรม รายงาน สถานะลูกค้า แยกตามประเภท ตาม Blueprint AS/400 (CRR130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm210c": {
    "code": "CRM210C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกข้อมูล",
    "title": "บันทืก/แก้ไข ใบขอซื้อรถยนต์",
    "fullTitle": "บันทืก/แก้ไข ใบขอซื้อรถยนต์ (CRM210C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM210S",
    "sourceMember": "CARSRC_members\\CRM210S.src",
    "description": "โปรแกรม บันทืก/แก้ไข ใบขอซื้อรถยนต์ ตาม Blueprint AS/400 (CRM210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm250c": {
    "code": "CRM250C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง",
    "fullTitle": "บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง (CRM250C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM250S",
    "sourceMember": "CARSRC_members\\CRM250S.src",
    "description": "โปรแกรม บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง ตาม Blueprint AS/400 (CRM250C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm260c": {
    "code": "CRM260C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง",
    "fullTitle": "บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง (CRM260C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM260S",
    "sourceMember": "CARSRC_members\\CRM260S.src",
    "description": "โปรแกรม บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง ตาม Blueprint AS/400 (CRM260C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm220c": {
    "code": "CRM220C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข เงินรับแทนล่วงหน้า",
    "fullTitle": "บันทึก/แก้ไข เงินรับแทนล่วงหน้า (CRM220C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM220S",
    "sourceMember": "CARSRC_members\\CRM220S.src",
    "description": "โปรแกรม บันทึก/แก้ไข เงินรับแทนล่วงหน้า ตาม Blueprint AS/400 (CRM220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm230c": {
    "code": "CRM230C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก การอนุมัติขายรถยนต์",
    "fullTitle": "บันทึก การอนุมัติขายรถยนต์ (CRM230C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM230S",
    "sourceMember": "CARSRC_members\\CRM230S.src",
    "description": "โปรแกรม บันทึก การอนุมัติขายรถยนต์ ตาม Blueprint AS/400 (CRM230C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm280c": {
    "code": "CRM280C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข รับเงินอื่นๆ",
    "fullTitle": "บันทึก/แก้ไข รับเงินอื่นๆ  (CRM280C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM280S",
    "sourceMember": "CARSRC_members\\CRM280S.src",
    "description": "โปรแกรม บันทึก/แก้ไข รับเงินอื่นๆ ตาม Blueprint AS/400 (CRM280C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm200c": {
    "code": "CRM200C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์",
    "fullTitle": "บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์  (CRM200C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM200S",
    "sourceMember": "CARSRC_members\\CRM200S.src",
    "description": "โปรแกรม บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์ ตาม Blueprint AS/400 (CRM200C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crm290c": {
    "code": "CRM290C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก การปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข",
    "fullTitle": "บันทึก การปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข (CRM290C)",
    "type": "DSPF",
    "as400Table": "iszdta.CRM290S",
    "sourceMember": "CARSRC_members\\CRM290S.src",
    "description": "โปรแกรม บันทึก การปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข ตาม Blueprint AS/400 (CRM290C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr210c": {
    "code": "CRR210C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานใบขอซื้อรถยนต์ประจำวัน",
    "fullTitle": "รายงานใบขอซื้อรถยนต์ประจำวัน (CRR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM565",
    "sourceMember": "CARSRC_members\\CRR210S.src",
    "description": "โปรแกรม รายงานใบขอซื้อรถยนต์ประจำวัน ตาม Blueprint AS/400 (CRR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr220c": {
    "code": "CRR220C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานการรับ/ยกเลิก เงินมัดจำประจำวัน",
    "fullTitle": "รายงานการรับ/ยกเลิก เงินมัดจำประจำวัน (CRR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRT412",
    "sourceMember": "CARSRC_members\\CRR220S.src",
    "description": "โปรแกรม รายงานการรับ/ยกเลิก เงินมัดจำประจำวัน ตาม Blueprint AS/400 (CRR220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr240c": {
    "code": "CRR240C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานการอนุมัติขายรถยนต์ประจำวัน",
    "fullTitle": "รายงานการอนุมัติขายรถยนต์ประจำวัน (CRR240C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM556",
    "sourceMember": "CARSRC_members\\CRR240S.src",
    "description": "โปรแกรม รายงานการอนุมัติขายรถยนต์ประจำวัน ตาม Blueprint AS/400 (CRR240C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr310c": {
    "code": "CRR310C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน",
    "fullTitle": "รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน (CRR310C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSEV03",
    "sourceMember": "CARSRC_members\\CRR310S.src",
    "description": "โปรแกรม รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน ตาม Blueprint AS/400 (CRR310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr250c": {
    "code": "CRR250C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานใบขอซื้อรถยนต์คงค้าง",
    "fullTitle": "รายงานใบขอซื้อรถยนต์คงค้าง (CRR250C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM470",
    "sourceMember": "CARSRC_members\\CRR250S.src",
    "description": "โปรแกรม รายงานใบขอซื้อรถยนต์คงค้าง ตาม Blueprint AS/400 (CRR250C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr260c": {
    "code": "CRR260C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานการเคลื่อนไหวใบขอซื้อรถยนต์",
    "fullTitle": "รายงานการเคลื่อนไหวใบขอซื้อรถยนต์ (CRR260C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM470",
    "sourceMember": "CARSRC_members\\CRR260S.src",
    "description": "โปรแกรม รายงานการเคลื่อนไหวใบขอซื้อรถยนต์ ตาม Blueprint AS/400 (CRR260C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr270c": {
    "code": "CRR270C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานค่าคอมมิสชั่น ตามพนักงานขาย",
    "fullTitle": "รายงานค่าคอมมิสชั่น ตามพนักงานขาย (CRR270C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM558",
    "sourceMember": "CARSRC_members\\CRR270S.src",
    "description": "โปรแกรม รายงานค่าคอมมิสชั่น ตามพนักงานขาย ตาม Blueprint AS/400 (CRR270C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr280c": {
    "code": "CRR280C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานสถานะใบรับเงินล่วงหน้า ก่อนอนุมัติขาย",
    "fullTitle": "รายงานสถานะใบรับเงินล่วงหน้า ก่อนอนุมัติขาย (CRR280C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRT409",
    "sourceMember": "CARSRC_members\\CRR280S.src",
    "description": "โปรแกรม รายงานสถานะใบรับเงินล่วงหน้า ก่อนอนุมัติขาย ตาม Blueprint AS/400 (CRR280C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr281c": {
    "code": "CRR281C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานสถานะใบรับเงินล่วงหน้า หลังอนุมัติขาย",
    "fullTitle": "รายงานสถานะใบรับเงินล่วงหน้า หลังอนุมัติขาย (CRR281C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM556",
    "sourceMember": "CARSRC_members\\CRR281S.src",
    "description": "โปรแกรม รายงานสถานะใบรับเงินล่วงหน้า หลังอนุมัติขาย ตาม Blueprint AS/400 (CRR281C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr290c": {
    "code": "CRR290C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานตรวจสอบบันทึกการขายรถยนต์",
    "fullTitle": "รายงานตรวจสอบบันทึกการขายรถยนต์ (CRR290C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM560",
    "sourceMember": "CARSRC_members\\CRR290S.src",
    "description": "โปรแกรม รายงานตรวจสอบบันทึกการขายรถยนต์ ตาม Blueprint AS/400 (CRR290C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr200c": {
    "code": "CRR200C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานสถานะแคมเปญคงค้าง",
    "fullTitle": "รายงานสถานะแคมเปญคงค้าง (CRR200C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM565",
    "sourceMember": "CARSRC_members\\CRR200S.src",
    "description": "โปรแกรม รายงานสถานะแคมเปญคงค้าง ตาม Blueprint AS/400 (CRR200C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "crr330c": {
    "code": "CRR330C",
    "systemNumber": 7,
    "systemName": "ระบบขายรถยนต์",
    "systemKey": "car_sales",
    "category": "รายงาน",
    "title": "รายงานของแถมจากศูนย์บริการ",
    "fullTitle": "รายงานของแถมจากศูนย์บริการ (CRR330C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKCPN01",
    "sourceMember": "CARSRC_members\\CRR330S.src",
    "description": "โปรแกรม รายงานของแถมจากศูนย์บริการ ตาม Blueprint AS/400 (CRR330C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบขอซื้อรถ",
            "as400Field": "ORDCR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่จอง/ขอซื้อ",
            "as400Field": "DTECR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSCR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERCR1",
            "format": "text"
        },
        {
            "key": "model_code",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODCR1",
            "format": "text"
        },
        {
            "key": "color",
            "label": "สีรถยนต์",
            "as400Field": "CLRCR1",
            "format": "text"
        },
        {
            "key": "deposit_amount",
            "label": "เงินมัดจำ",
            "as400Field": "DEPCR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "car_price",
            "label": "ราคารถยนต์",
            "as400Field": "PRICR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm110c": {
    "code": "ARM110C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "บันทึกข้อมูล",
    "title": "เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า",
    "fullTitle": "เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า (ARM110C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM110S",
    "sourceMember": "CUSSRC_members\\ARM110S.src",
    "description": "โปรแกรม เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า ตาม Blueprint AS/400 (ARM110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm120c": {
    "code": "ARM120C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "บันทึกข้อมูล",
    "title": "อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า",
    "fullTitle": "อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า (ARM120C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM120S",
    "sourceMember": "CUSSRC_members\\ARM120S.src",
    "description": "โปรแกรม อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า ตาม Blueprint AS/400 (ARM120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm130c": {
    "code": "ARM130C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "บันทึกข้อมูล",
    "title": "เปิดใบส่งสินค้า/ใบกำกับภาษี อ้างถึงใบคำสั่งซื้อจากลูกค้า",
    "fullTitle": "เปิดใบส่งสินค้า/ใบกำกับภาษี อ้างถึงใบคำสั่งซื้อจากลูกค้า (ARM130C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM130S",
    "sourceMember": "CUSSRC_members\\ARM130S.src",
    "description": "โปรแกรม เปิดใบส่งสินค้า/ใบกำกับภาษี อ้างถึงใบคำสั่งซื้อจากลูกค้า ตาม Blueprint AS/400 (ARM130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm140c": {
    "code": "ARM140C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "บันทึกข้อมูล",
    "title": "เปิดใบส่งสินค้า/ใบกำกับภาษี ไม่อ้างถึงใบคำสั่งซื้อจากลูกค้า",
    "fullTitle": "เปิดใบส่งสินค้า/ใบกำกับภาษี ไม่อ้างถึงใบคำสั่งซื้อจากลูกค้า (ARM140C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM140S",
    "sourceMember": "CUSSRC_members\\ARM140S.src",
    "description": "โปรแกรม เปิดใบส่งสินค้า/ใบกำกับภาษี ไม่อ้างถึงใบคำสั่งซื้อจากลูกค้า ตาม Blueprint AS/400 (ARM140C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm150c": {
    "code": "ARM150C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "บันทึกข้อมูล",
    "title": "เปิดใบรับคืน/ส่งคืนสินค้า อ้างถึงเลขที่ใบกำกับภาษี",
    "fullTitle": "เปิดใบรับคืน/ส่งคืนสินค้า อ้างถึงเลขที่ใบกำกับภาษี (ARM150C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM150S",
    "sourceMember": "CUSSRC_members\\ARM150S.src",
    "description": "โปรแกรม เปิดใบรับคืน/ส่งคืนสินค้า อ้างถึงเลขที่ใบกำกับภาษี ตาม Blueprint AS/400 (ARM150C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arp110c": {
    "code": "ARP110C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "ประมวลผล",
    "title": "รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย",
    "fullTitle": "รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย (ARP110C)",
    "type": "CLP",
    "as400Table": "iszdta.BIKST351",
    "sourceMember": "SALSRC_members\\ARP110.src",
    "description": "โปรแกรม รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย ตาม Blueprint AS/400 (ARP110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "blr210c": {
    "code": "BLR210C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "รายงาน",
    "title": "รายงานใบคำสั่งซื้อจากลูกค้าคงค้าง",
    "fullTitle": "รายงานใบคำสั่งซื้อจากลูกค้าคงค้าง (BLR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM158",
    "sourceMember": "CUSSRC_members\\BLR210S.src",
    "description": "โปรแกรม รายงานใบคำสั่งซื้อจากลูกค้าคงค้าง ตาม Blueprint AS/400 (BLR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "blr220c": {
    "code": "BLR220C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "รายงาน",
    "title": "รายงานการส่งของตามใบคำสั่งซื้อจากลูกค้า",
    "fullTitle": "รายงานการส่งของตามใบคำสั่งซื้อจากลูกค้า (BLR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM101",
    "sourceMember": "CUSSRC_members\\BLR220S.src",
    "description": "โปรแกรม รายงานการส่งของตามใบคำสั่งซื้อจากลูกค้า ตาม Blueprint AS/400 (BLR220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "blr260c": {
    "code": "BLR260C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "รายงาน",
    "title": "รายงานแสดงผลกำไรขาดทุนตามรหัสงาน",
    "fullTitle": "รายงานแสดงผลกำไรขาดทุนตามรหัสงาน (BLR260C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM160",
    "sourceMember": "CUSSRC_members\\BLR260S.src",
    "description": "โปรแกรม รายงานแสดงผลกำไรขาดทุนตามรหัสงาน ตาม Blueprint AS/400 (BLR260C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "bil120c": {
    "code": "BIL120C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบใบคำสั่งซื้อจากลูกค้าประจำวัน",
    "fullTitle": "รายงาน ตรวจสอบใบคำสั่งซื้อจากลูกค้าประจำวัน (BIL120C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOT155",
    "sourceMember": "DAYSRC_members\\BIL120S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบใบคำสั่งซื้อจากลูกค้าประจำวัน ตาม Blueprint AS/400 (BIL120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "bil130c": {
    "code": "BIL130C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบการอนุมัติใบคำสั่งซื้อจากลูกค้า",
    "fullTitle": "รายงาน ตรวจสอบการอนุมัติใบคำสั่งซื้อจากลูกค้า (BIL130C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม รายงาน ตรวจสอบการอนุมัติใบคำสั่งซื้อจากลูกค้า ตาม Blueprint AS/400 (BIL130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "bil140c": {
    "code": "BIL140C",
    "systemNumber": 8,
    "systemName": "ระบบขายสินค้าทั่วไป",
    "systemKey": "general_sales",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบใบส่งสินค้าประจำวัน ภายใต้ลูกหนี้",
    "fullTitle": "รายงาน ตรวจสอบใบส่งสินค้าประจำวัน ภายใต้ลูกหนี้ (BIL140C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM162",
    "sourceMember": "DAYSRC_members\\BIL140S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบใบส่งสินค้าประจำวัน ภายใต้ลูกหนี้ ตาม Blueprint AS/400 (BIL140C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "order_no",
            "label": "เลขที่ใบคำสั่งซื้อ",
            "as400Field": "ORDAR1",
            "format": "text"
        },
        {
            "key": "order_date",
            "label": "วันที่สั่งซื้อ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "item_code",
            "label": "รหัสสินค้า",
            "as400Field": "ITMAR1",
            "format": "text"
        },
        {
            "key": "item_name",
            "label": "ชื่อสินค้า",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวนสั่ง",
            "as400Field": "QTYAR1",
            "format": "number",
            "align": "right"
        },
        {
            "key": "unit_price",
            "label": "ราคาขาย",
            "as400Field": "PRIAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวม",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm200c": {
    "code": "ARM200C",
    "systemNumber": 9,
    "systemName": "ระบบรับเงิน",
    "systemKey": "receipts",
    "category": "บันทึกข้อมูล",
    "title": "ออกใบวางบิล อ้างถึงใบกำกับภาษี",
    "fullTitle": "ออกใบวางบิล อ้างถึงใบกำกับภาษี (ARM200C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM200S",
    "sourceMember": "CUSSRC_members\\ARM200S.src",
    "description": "โปรแกรม ออกใบวางบิล อ้างถึงใบกำกับภาษี ตาม Blueprint AS/400 (ARM200C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "receipt_no",
            "label": "เลขที่ใบเสร็จ/ใบวางบิล",
            "as400Field": "DOCRC1",
            "format": "text"
        },
        {
            "key": "receipt_date",
            "label": "วันที่ออกเอกสาร",
            "as400Field": "DTERC1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSRC1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "inv_ref",
            "label": "อ้างถึงใบกำกับภาษี",
            "as400Field": "INVRC1",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทรับเงิน",
            "as400Field": "TYPRC1",
            "format": "badge"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQRC1",
            "format": "text"
        },
        {
            "key": "received_amount",
            "label": "ยอดเงินรับชำระ",
            "as400Field": "AMTRC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm210c": {
    "code": "ARM210C",
    "systemNumber": 9,
    "systemName": "ระบบรับเงิน",
    "systemKey": "receipts",
    "category": "บันทึกข้อมูล",
    "title": "ออกใบเสร็จรับเงิน อ้างถึงใบกำกับภาษี",
    "fullTitle": "ออกใบเสร็จรับเงิน อ้างถึงใบกำกับภาษี (ARM210C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM210S",
    "sourceMember": "CUSSRC_members\\ARM210S.src",
    "description": "โปรแกรม ออกใบเสร็จรับเงิน อ้างถึงใบกำกับภาษี ตาม Blueprint AS/400 (ARM210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "receipt_no",
            "label": "เลขที่ใบเสร็จ/ใบวางบิล",
            "as400Field": "DOCRC1",
            "format": "text"
        },
        {
            "key": "receipt_date",
            "label": "วันที่ออกเอกสาร",
            "as400Field": "DTERC1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSRC1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "inv_ref",
            "label": "อ้างถึงใบกำกับภาษี",
            "as400Field": "INVRC1",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทรับเงิน",
            "as400Field": "TYPRC1",
            "format": "badge"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQRC1",
            "format": "text"
        },
        {
            "key": "received_amount",
            "label": "ยอดเงินรับชำระ",
            "as400Field": "AMTRC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm220c": {
    "code": "ARM220C",
    "systemNumber": 9,
    "systemName": "ระบบรับเงิน",
    "systemKey": "receipts",
    "category": "บันทึกข้อมูล",
    "title": "นำฝากเช็คเข้าบัญชีเมือครบกำหนด",
    "fullTitle": "นำฝากเช็คเข้าบัญชีเมือครบกำหนด (ARM220C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM220S",
    "sourceMember": "CUSSRC_members\\ARM220S.src",
    "description": "โปรแกรม นำฝากเช็คเข้าบัญชีเมือครบกำหนด ตาม Blueprint AS/400 (ARM220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "receipt_no",
            "label": "เลขที่ใบเสร็จ/ใบวางบิล",
            "as400Field": "DOCRC1",
            "format": "text"
        },
        {
            "key": "receipt_date",
            "label": "วันที่ออกเอกสาร",
            "as400Field": "DTERC1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSRC1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "inv_ref",
            "label": "อ้างถึงใบกำกับภาษี",
            "as400Field": "INVRC1",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทรับเงิน",
            "as400Field": "TYPRC1",
            "format": "badge"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQRC1",
            "format": "text"
        },
        {
            "key": "received_amount",
            "label": "ยอดเงินรับชำระ",
            "as400Field": "AMTRC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm230c": {
    "code": "ARM230C",
    "systemNumber": 9,
    "systemName": "ระบบรับเงิน",
    "systemKey": "receipts",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน้ต ล่วงหน้า",
    "fullTitle": "บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน้ต ล่วงหน้า (ARM230C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM230S",
    "sourceMember": "CUSSRC_members\\ARM230S.src",
    "description": "โปรแกรม บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน้ต ล่วงหน้า ตาม Blueprint AS/400 (ARM230C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "receipt_no",
            "label": "เลขที่ใบเสร็จ/ใบวางบิล",
            "as400Field": "DOCRC1",
            "format": "text"
        },
        {
            "key": "receipt_date",
            "label": "วันที่ออกเอกสาร",
            "as400Field": "DTERC1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSRC1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "inv_ref",
            "label": "อ้างถึงใบกำกับภาษี",
            "as400Field": "INVRC1",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทรับเงิน",
            "as400Field": "TYPRC1",
            "format": "badge"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQRC1",
            "format": "text"
        },
        {
            "key": "received_amount",
            "label": "ยอดเงินรับชำระ",
            "as400Field": "AMTRC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm240c": {
    "code": "ARM240C",
    "systemNumber": 9,
    "systemName": "ระบบรับเงิน",
    "systemKey": "receipts",
    "category": "บันทึกข้อมูล",
    "title": "ทำการเปลี่ยนหรือแลกเช็ด",
    "fullTitle": "ทำการเปลี่ยนหรือแลกเช็ด (ARM240C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM240S",
    "sourceMember": "CUSSRC_members\\ARM240S.src",
    "description": "โปรแกรม ทำการเปลี่ยนหรือแลกเช็ด ตาม Blueprint AS/400 (ARM240C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "receipt_no",
            "label": "เลขที่ใบเสร็จ/ใบวางบิล",
            "as400Field": "DOCRC1",
            "format": "text"
        },
        {
            "key": "receipt_date",
            "label": "วันที่ออกเอกสาร",
            "as400Field": "DTERC1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSRC1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "inv_ref",
            "label": "อ้างถึงใบกำกับภาษี",
            "as400Field": "INVRC1",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทรับเงิน",
            "as400Field": "TYPRC1",
            "format": "badge"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQRC1",
            "format": "text"
        },
        {
            "key": "received_amount",
            "label": "ยอดเงินรับชำระ",
            "as400Field": "AMTRC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr210c": {
    "code": "ARR210C",
    "systemNumber": 9,
    "systemName": "ระบบรับเงิน",
    "systemKey": "receipts",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงานตรวจสอบใบวางบิลประจำวัน",
    "fullTitle": "รายงานตรวจสอบใบวางบิลประจำวัน (ARR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM2",
    "sourceMember": "ARSRC_members\\ARR210S.src",
    "description": "โปรแกรม รายงานตรวจสอบใบวางบิลประจำวัน ตาม Blueprint AS/400 (ARR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "receipt_no",
            "label": "เลขที่ใบเสร็จ/ใบวางบิล",
            "as400Field": "DOCRC1",
            "format": "text"
        },
        {
            "key": "receipt_date",
            "label": "วันที่ออกเอกสาร",
            "as400Field": "DTERC1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSRC1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "inv_ref",
            "label": "อ้างถึงใบกำกับภาษี",
            "as400Field": "INVRC1",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทรับเงิน",
            "as400Field": "TYPRC1",
            "format": "badge"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQRC1",
            "format": "text"
        },
        {
            "key": "received_amount",
            "label": "ยอดเงินรับชำระ",
            "as400Field": "AMTRC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr230c": {
    "code": "ARR230C",
    "systemNumber": 9,
    "systemName": "ระบบรับเงิน",
    "systemKey": "receipts",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงานตรวจสอบใบรับเงินประจำวัน",
    "fullTitle": "รายงานตรวจสอบใบรับเงินประจำวัน (ARR230C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM183",
    "sourceMember": "ARSRC_members\\ARR230S.src",
    "description": "โปรแกรม รายงานตรวจสอบใบรับเงินประจำวัน ตาม Blueprint AS/400 (ARR230C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "receipt_no",
            "label": "เลขที่ใบเสร็จ/ใบวางบิล",
            "as400Field": "DOCRC1",
            "format": "text"
        },
        {
            "key": "receipt_date",
            "label": "วันที่ออกเอกสาร",
            "as400Field": "DTERC1",
            "format": "date"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกค้า",
            "as400Field": "CUSRC1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้า",
            "format": "text"
        },
        {
            "key": "inv_ref",
            "label": "อ้างถึงใบกำกับภาษี",
            "as400Field": "INVRC1",
            "format": "text"
        },
        {
            "key": "pay_type",
            "label": "ประเภทรับเงิน",
            "as400Field": "TYPRC1",
            "format": "badge"
        },
        {
            "key": "cheque_no",
            "label": "เลขที่เช็ค",
            "as400Field": "CHQRC1",
            "format": "text"
        },
        {
            "key": "received_amount",
            "label": "ยอดเงินรับชำระ",
            "as400Field": "AMTRC1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgm110c": {
    "code": "RGM110C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "บันทึกข้อมูล",
    "title": "ปรับปรุงรหัสเริ่มต้นของระบบ",
    "fullTitle": "ปรับปรุงรหัสเริ่มต้นของระบบ (RGM110C)",
    "type": "DSPF",
    "as400Table": "iszdta.RGM110S",
    "sourceMember": "REGSRC_members\\RGM110S.src",
    "description": "โปรแกรม ปรับปรุงรหัสเริ่มต้นของระบบ ตาม Blueprint AS/400 (RGM110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgr110c": {
    "code": "RGR110C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "บันทึกข้อมูล",
    "title": "รายงาน รหัสเริ่มต้นของระบบ",
    "fullTitle": "รายงาน รหัสเริ่มต้นของระบบ (RGR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.PAYCDE01",
    "sourceMember": "REGSRC_members\\RGR110S.src",
    "description": "โปรแกรม รายงาน รหัสเริ่มต้นของระบบ ตาม Blueprint AS/400 (RGR110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgm260c": {
    "code": "RGM260C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข เงินรับแทนทะเบียน",
    "fullTitle": "บันทึก/แก้ไข เงินรับแทนทะเบียน (RGM260C)",
    "type": "DSPF",
    "as400Table": "iszdta.RGM260S",
    "sourceMember": "REGSRC_members\\RGM260S.src",
    "description": "โปรแกรม บันทึก/แก้ไข เงินรับแทนทะเบียน ตาม Blueprint AS/400 (RGM260C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgm220c": {
    "code": "RGM220C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข เคลียร์เงินทะเบียน",
    "fullTitle": "บันทึก/แก้ไข เคลียร์เงินทะเบียน (RGM220C)",
    "type": "DSPF",
    "as400Table": "iszdta.RGM220S",
    "sourceMember": "REGSRC_members\\RGM220S.src",
    "description": "โปรแกรม บันทึก/แก้ไข เคลียร์เงินทะเบียน ตาม Blueprint AS/400 (RGM220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgm270c": {
    "code": "RGM270C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค",
    "fullTitle": "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค (RGM270C)",
    "type": "DSPF",
    "as400Table": "iszdta.RGM270S",
    "sourceMember": "REGSRC_members\\RGM270S.src",
    "description": "โปรแกรม บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค ตาม Blueprint AS/400 (RGM270C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgr310c": {
    "code": "RGR310C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "รายงาน",
    "title": "รายงาน ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย",
    "fullTitle": "รายงาน ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย (RGR310C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM653",
    "sourceMember": "REGSRC_members\\RGR310S.src",
    "description": "โปรแกรม รายงาน ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย ตาม Blueprint AS/400 (RGR310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgr320c": {
    "code": "RGR320C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "รายงาน",
    "title": "รายงาน สถานะค่าจดทะเบียน",
    "fullTitle": "รายงาน สถานะค่าจดทะเบียน   (RGR320C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKNB1",
    "sourceMember": "REGSRC_members\\RGR320S.src",
    "description": "โปรแกรม รายงาน สถานะค่าจดทะเบียน ตาม Blueprint AS/400 (RGR320C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgr330c": {
    "code": "RGR330C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "รายงาน",
    "title": "รายงาน เคลื่อนไหวจดทะเบียน",
    "fullTitle": "รายงาน เคลื่อนไหวจดทะเบียน   (RGR330C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKOM565",
    "sourceMember": "REGSRC_members\\RGR330S.src",
    "description": "โปรแกรม รายงาน เคลื่อนไหวจดทะเบียน ตาม Blueprint AS/400 (RGR330C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rgr340c": {
    "code": "RGR340C",
    "systemNumber": 10,
    "systemName": "ระบบทะเบียน",
    "systemKey": "registration",
    "category": "รายงาน",
    "title": "รายงาน การจดทะเบียน ประจำเดือน",
    "fullTitle": "รายงาน การจดทะเบียน ประจำเดือน  (RGR340C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM757",
    "sourceMember": "REGSRC_members\\RGR340S.src",
    "description": "โปรแกรม รายงาน การจดทะเบียน ประจำเดือน ตาม Blueprint AS/400 (RGR340C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "doc_no",
            "label": "เลขที่บันทึกทะเบียน",
            "as400Field": "DOCRG1",
            "format": "text"
        },
        {
            "key": "doc_date",
            "label": "วันที่บันทึก",
            "as400Field": "DTERG1",
            "format": "date"
        },
        {
            "key": "cust_name",
            "label": "ชื่อผู้ถือกรรมสิทธิ์",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซี/Frame No.",
            "as400Field": "SERRG1",
            "format": "text"
        },
        {
            "key": "plate_no",
            "label": "เลขทะเบียนรถ",
            "as400Field": "PLTRG1",
            "format": "text"
        },
        {
            "key": "province",
            "label": "จังหวัด",
            "as400Field": "PRVRG1",
            "format": "text"
        },
        {
            "key": "fee_advance",
            "label": "เงินรับแทนล่วงหน้า",
            "as400Field": "ADVAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "fee_actual",
            "label": "ค่าธรรมเนียมจริง",
            "as400Field": "ACTAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance",
            "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม",
            "as400Field": "BALAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpm110c": {
    "code": "RPM110C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "บันทึกข้อมูล",
    "title": "กำหนดค่าเริ่มต้น",
    "fullTitle": "กำหนดค่าเริ่มต้น (RPM110C)",
    "type": "DSPF",
    "as400Table": "iszdta.RPM110S",
    "sourceMember": "REDSRC_members\\RPM110S.src",
    "description": "โปรแกรม กำหนดค่าเริ่มต้น ตาม Blueprint AS/400 (RPM110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpm210c": {
    "code": "RPM210C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "บันทึกข้อมูล",
    "title": "บันทีก/แก้ไข รับเงินมัดจำป้ายแดง",
    "fullTitle": "บันทีก/แก้ไข รับเงินมัดจำป้ายแดง (RPM210C)",
    "type": "DSPF",
    "as400Table": "iszdta.RPM210S",
    "sourceMember": "REDSRC_members\\RPM210S.src",
    "description": "โปรแกรม บันทีก/แก้ไข รับเงินมัดจำป้ายแดง ตาม Blueprint AS/400 (RPM210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpm220c": {
    "code": "RPM220C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "บันทึกข้อมูล",
    "title": "บันทีก/แก้ไข เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง",
    "fullTitle": "บันทีก/แก้ไข เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง (RPM220C)",
    "type": "DSPF",
    "as400Table": "iszdta.RPM220S",
    "sourceMember": "REDSRC_members\\RPM220S.src",
    "description": "โปรแกรม บันทีก/แก้ไข เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง ตาม Blueprint AS/400 (RPM220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpm230c": {
    "code": "RPM230C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง",
    "fullTitle": "บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง (RPM230C)",
    "type": "DSPF",
    "as400Table": "iszdta.RPM230S",
    "sourceMember": "REDSRC_members\\RPM230S.src",
    "description": "โปรแกรม บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง ตาม Blueprint AS/400 (RPM230C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpm240c": {
    "code": "RPM240C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค",
    "fullTitle": "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค (RPM240C)",
    "type": "DSPF",
    "as400Table": "iszdta.RPM240S",
    "sourceMember": "REDSRC_members\\RPM240S.src",
    "description": "โปรแกรม บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค ตาม Blueprint AS/400 (RPM240C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpr310c": {
    "code": "RPR310C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "รายงาน",
    "title": "รายงาน ทะเบียนป้ายแดงคงเหลือ",
    "fullTitle": "รายงาน ทะเบียนป้ายแดงคงเหลือ  (RPR310C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRM301",
    "sourceMember": "REDSRC_members\\RPR310S.src",
    "description": "โปรแกรม รายงาน ทะเบียนป้ายแดงคงเหลือ ตาม Blueprint AS/400 (RPR310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpr320c": {
    "code": "RPR320C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "รายงาน",
    "title": "รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง",
    "fullTitle": "รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง (RPR320C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRT752",
    "sourceMember": "REDSRC_members\\RPR320S.src",
    "description": "โปรแกรม รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง ตาม Blueprint AS/400 (RPR320C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpr330c": {
    "code": "RPR330C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "รายงาน",
    "title": "รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย",
    "fullTitle": "รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย (RPR330C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM653",
    "sourceMember": "REDSRC_members\\RPR330S.src",
    "description": "โปรแกรม รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย ตาม Blueprint AS/400 (RPR330C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpr340c": {
    "code": "RPR340C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "รายงาน",
    "title": "รายงาน สถานะใบรับเงินมัดจำป้ายแดง",
    "fullTitle": "รายงาน สถานะใบรับเงินมัดจำป้ายแดง (RPR340C)",
    "type": "PRTF",
    "as400Table": "iszdta.PAYCDE",
    "sourceMember": "REDSRC_members\\RPR340S.src",
    "description": "โปรแกรม รายงาน สถานะใบรับเงินมัดจำป้ายแดง ตาม Blueprint AS/400 (RPR340C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpr350c": {
    "code": "RPR350C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "รายงาน",
    "title": "รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง",
    "fullTitle": "รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง  (RPR350C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKYM411",
    "sourceMember": "REDSRC_members\\RPR350S.src",
    "description": "โปรแกรม รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง ตาม Blueprint AS/400 (RPR350C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "rpr370c": {
    "code": "RPR370C",
    "systemNumber": 11,
    "systemName": "ระบบป้ายแดง",
    "systemKey": "red_plates",
    "category": "รายงาน",
    "title": "รายงาน การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร",
    "fullTitle": "รายงาน การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร (RPR370C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKRT758",
    "sourceMember": "REDSRC_members\\RPR370S.src",
    "description": "โปรแกรม รายงาน การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร ตาม Blueprint AS/400 (RPR370C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "plate_no",
            "label": "หมายเลขป้ายแดง",
            "as400Field": "PLTRP1",
            "format": "text"
        },
        {
            "key": "borrow_date",
            "label": "วันที่เบิก/ยืม",
            "as400Field": "DTERP1",
            "format": "date"
        },
        {
            "key": "salesman",
            "label": "พนักงานผู้เบิก",
            "as400Field": "SLSRP1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกค้าผู้ใช้รถ",
            "format": "text"
        },
        {
            "key": "frame_no",
            "label": "เลขคัสซีรถยนต์",
            "as400Field": "SERRP1",
            "format": "text"
        },
        {
            "key": "model",
            "label": "รุ่นรถยนต์",
            "as400Field": "MODRP1",
            "format": "text"
        },
        {
            "key": "deposit",
            "label": "เงินมัดจำป้ายแดง",
            "as400Field": "DEPRP1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "return_due",
            "label": "กำหนดส่งคืน",
            "as400Field": "DUERP1",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr310c": {
    "code": "ARR310C",
    "systemNumber": 12,
    "systemName": "ระบบลูกหนี้การค้า",
    "systemKey": "ar",
    "category": "รายงาน",
    "title": "รายงานลูกหนี้คงค้าง",
    "fullTitle": "รายงานลูกหนี้คงค้าง (ARR310C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM178",
    "sourceMember": "ARSRC_members\\ARR310S.src",
    "description": "โปรแกรม รายงานลูกหนี้คงค้าง ตาม Blueprint AS/400 (ARR310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกหนี้",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกหนี้การค้า",
            "as400Field": "TNMAR1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVAR1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEAR1",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr320c": {
    "code": "ARR320C",
    "systemNumber": 12,
    "systemName": "ระบบลูกหนี้การค้า",
    "systemKey": "ar",
    "category": "รายงาน",
    "title": "รายงานทะเบียนเช็ด",
    "fullTitle": "รายงานทะเบียนเช็ด (ARR320C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM173",
    "sourceMember": "ARSRC_members\\ARR320S.src",
    "description": "โปรแกรม รายงานทะเบียนเช็ด ตาม Blueprint AS/400 (ARR320C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกหนี้",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกหนี้การค้า",
            "as400Field": "TNMAR1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVAR1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEAR1",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr350c": {
    "code": "ARR350C",
    "systemNumber": 12,
    "systemName": "ระบบลูกหนี้การค้า",
    "systemKey": "ar",
    "category": "รายงาน",
    "title": "รายงานความเคลื่อนไหวลูกหนี้",
    "fullTitle": "รายงานความเคลื่อนไหวลูกหนี้ (ARR350C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM185",
    "sourceMember": "ARSRC_members\\ARR350S.src",
    "description": "โปรแกรม รายงานความเคลื่อนไหวลูกหนี้ ตาม Blueprint AS/400 (ARR350C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกหนี้",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกหนี้การค้า",
            "as400Field": "TNMAR1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVAR1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEAR1",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr360c": {
    "code": "ARR360C",
    "systemNumber": 12,
    "systemName": "ระบบลูกหนี้การค้า",
    "systemKey": "ar",
    "category": "รายงาน",
    "title": "รายงานสรุปความเคลื่อนไหวลูกหนี้",
    "fullTitle": "รายงานสรุปความเคลื่อนไหวลูกหนี้ (ARR360C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM3",
    "sourceMember": "ARSRC_members\\ARR360S.src",
    "description": "โปรแกรม รายงานสรุปความเคลื่อนไหวลูกหนี้ ตาม Blueprint AS/400 (ARR360C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกหนี้",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกหนี้การค้า",
            "as400Field": "TNMAR1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVAR1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEAR1",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr330c": {
    "code": "ARR330C",
    "systemNumber": 12,
    "systemName": "ระบบลูกหนี้การค้า",
    "systemKey": "ar",
    "category": "รายงาน",
    "title": "รายงานวิเคราะห์อายุลูกหนี้",
    "fullTitle": "รายงานวิเคราะห์อายุลูกหนี้ (ARR330C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM171",
    "sourceMember": "ARSRC_members\\ARR330S.src",
    "description": "โปรแกรม รายงานวิเคราะห์อายุลูกหนี้ ตาม Blueprint AS/400 (ARR330C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกหนี้",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกหนี้การค้า",
            "as400Field": "TNMAR1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVAR1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEAR1",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr340c": {
    "code": "ARR340C",
    "systemNumber": 12,
    "systemName": "ระบบลูกหนี้การค้า",
    "systemKey": "ar",
    "category": "รายงาน",
    "title": "รายงานแสดงรายละเอียดวิเคราะห์อายุลูกหนี้",
    "fullTitle": "รายงานแสดงรายละเอียดวิเคราะห์อายุลูกหนี้ (ARR340C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAM172",
    "sourceMember": "ARSRC_members\\ARR340S.src",
    "description": "โปรแกรม รายงานแสดงรายละเอียดวิเคราะห์อายุลูกหนี้ ตาม Blueprint AS/400 (ARR340C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกหนี้",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกหนี้การค้า",
            "as400Field": "TNMAR1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVAR1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEAR1",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arq110c": {
    "code": "ARQ110C",
    "systemNumber": 12,
    "systemName": "ระบบลูกหนี้การค้า",
    "systemKey": "ar",
    "category": "สอบถามข้อมูล",
    "title": "สอบถามข้อมูลระบบลูกหนี้",
    "fullTitle": "สอบถามข้อมูลระบบลูกหนี้ (ARQ110C)",
    "type": "INQUIRY",
    "as400Table": "iszdta.ARQ110S",
    "sourceMember": "ARSRC_members\\ARQ110S.src",
    "description": "โปรแกรม สอบถามข้อมูลระบบลูกหนี้ ตาม Blueprint AS/400 (ARQ110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "cust_code",
            "label": "รหัสลูกหนี้",
            "as400Field": "CUSAR1",
            "format": "text"
        },
        {
            "key": "cust_name",
            "label": "ชื่อลูกหนี้การค้า",
            "as400Field": "TNMAR1",
            "format": "text"
        },
        {
            "key": "inv_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "INVAR1",
            "format": "text"
        },
        {
            "key": "inv_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "DTEAR1",
            "format": "date"
        },
        {
            "key": "due_date",
            "label": "วันครบกำหนด",
            "as400Field": "DUEAR1",
            "format": "date"
        },
        {
            "key": "inv_amount",
            "label": "ยอดหนี้ตามใบกำกับ",
            "as400Field": "AMTAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "paid_amount",
            "label": "ชำระแล้ว",
            "as400Field": "PAYAR1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "balance_amount",
            "label": "ยอดหนี้คงค้าง",
            "as400Field": "BALAR1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar110c": {
    "code": "SAR110C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานการขายสินค้ารายวัน",
    "fullTitle": "รายงานการขายสินค้ารายวัน (SAR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM353",
    "sourceMember": "SALSRC_members\\SAR110S.src",
    "description": "โปรแกรม รายงานการขายสินค้ารายวัน ตาม Blueprint AS/400 (SAR110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar210c": {
    "code": "SAR210C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า",
    "fullTitle": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า (SAR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM154",
    "sourceMember": "SALSRC_members\\SAR210S.src",
    "description": "โปรแกรม รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า ตาม Blueprint AS/400 (SAR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar220c": {
    "code": "SAR220C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า",
    "fullTitle": "รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า (SAR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM154",
    "sourceMember": "SALSRC_members\\SAR220S.src",
    "description": "โปรแกรม รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า ตาม Blueprint AS/400 (SAR220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar230c": {
    "code": "SAR230C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า",
    "fullTitle": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า (SAR230C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM155",
    "sourceMember": "SALSRC_members\\SAR230S.src",
    "description": "โปรแกรม รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า ตาม Blueprint AS/400 (SAR230C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar240c": {
    "code": "SAR240C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่",
    "fullTitle": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่ (SAR240C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM156",
    "sourceMember": "SALSRC_members\\SAR240S.src",
    "description": "โปรแกรม รายงานยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่ ตาม Blueprint AS/400 (SAR240C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar250c": {
    "code": "SAR250C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย",
    "fullTitle": "รายงานยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย (SAR250C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM157",
    "sourceMember": "SALSRC_members\\SAR250S.src",
    "description": "โปรแกรม รายงานยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย ตาม Blueprint AS/400 (SAR250C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar260c": {
    "code": "SAR260C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย",
    "fullTitle": "รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย (SAR260C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM157",
    "sourceMember": "SALSRC_members\\SAR260S.src",
    "description": "โปรแกรม รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย ตาม Blueprint AS/400 (SAR260C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar270c": {
    "code": "SAR270C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานวิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า",
    "fullTitle": "รายงานวิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า (SAR270C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM351",
    "sourceMember": "SALSRC_members\\SAR270S.src",
    "description": "โปรแกรม รายงานวิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า ตาม Blueprint AS/400 (SAR270C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar280c": {
    "code": "SAR280C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า",
    "fullTitle": "รายงานยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า (SAR280C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSW151",
    "sourceMember": "SALSRC_members\\SAR280S.src",
    "description": "โปรแกรม รายงานยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า ตาม Blueprint AS/400 (SAR280C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sar290c": {
    "code": "SAR290C",
    "systemNumber": 13,
    "systemName": "ระบบวิเคราะห์ขาย",
    "systemKey": "sales_analysis",
    "category": "รายงาน",
    "title": "รายงานวิเคราะห์อันดับยอดขายสินค้า",
    "fullTitle": "รายงานวิเคราะห์อันดับยอดขายสินค้า (SAR290C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKSM361",
    "sourceMember": "SALSRC_members\\SAR290S.src",
    "description": "โปรแกรม รายงานวิเคราะห์อันดับยอดขายสินค้า ตาม Blueprint AS/400 (SAR290C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "code",
            "label": "รหัสเอกสาร/รายการ",
            "as400Field": "DOCID",
            "format": "text"
        },
        {
            "key": "date",
            "label": "วันที่ทำรายการ",
            "as400Field": "DOCDTE",
            "format": "date"
        },
        {
            "key": "name",
            "label": "รายละเอียด",
            "format": "text"
        },
        {
            "key": "qty",
            "label": "จำนวน",
            "as400Field": "QTY",
            "format": "number",
            "align": "right"
        },
        {
            "key": "amount",
            "label": "ยอดเงิน",
            "as400Field": "AMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm210c": {
    "code": "GLM210C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "บันทึกข้อมูล",
    "title": "บันทึการลงบัญชีประจำวัน",
    "fullTitle": "บันทึการลงบัญชีประจำวัน (GLM210C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM210S",
    "sourceMember": "GLSRC_members\\GLM210S.src",
    "description": "โปรแกรม บันทึการลงบัญชีประจำวัน ตาม Blueprint AS/400 (GLM210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr410c": {
    "code": "APR410C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "บันทึกข้อมูล",
    "title": "พิมพ์แบบฟอร์มใบสำคัญ",
    "fullTitle": "พิมพ์แบบฟอร์มใบสำคัญ (APR410C)",
    "type": "PRTF",
    "as400Table": "iszdta.APR410S",
    "sourceMember": "PURSRC_members\\APR410S.src",
    "description": "โปรแกรม พิมพ์แบบฟอร์มใบสำคัญ ตาม Blueprint AS/400 (APR410C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr210c": {
    "code": "GLR210C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "บันทึกข้อมูล",
    "title": "รายงานตรวจสอบการบันทึกบัญชีประจำวัน เรียงตามวันที่",
    "fullTitle": "รายงานตรวจสอบการบันทึกบัญชีประจำวัน เรียงตามวันที่ (GLR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKGT152",
    "sourceMember": "GLSRC_members\\GLR210S.src",
    "description": "โปรแกรม รายงานตรวจสอบการบันทึกบัญชีประจำวัน เรียงตามวันที่ ตาม Blueprint AS/400 (GLR210C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr220c": {
    "code": "GLR220C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "บันทึกข้อมูล",
    "title": "รายงานตรวจสอบการบันทึกบัญชีประจำวัน เรียงตามชุด",
    "fullTitle": "รายงานตรวจสอบการบันทึกบัญชีประจำวัน เรียงตามชุด (GLR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKGT153",
    "sourceMember": "GLSRC_members\\GLR220S.src",
    "description": "โปรแกรม รายงานตรวจสอบการบันทึกบัญชีประจำวัน เรียงตามชุด ตาม Blueprint AS/400 (GLR220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr222c": {
    "code": "GLR222C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "บันทึกข้อมูล",
    "title": "รายงาน สรุปสมุดรายวันทั้งหมด",
    "fullTitle": "รายงาน สรุปสมุดรายวันทั้งหมด (GLR222C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": "GLSRC_members\\GLR222P.src",
    "description": "โปรแกรม รายงาน สรุปสมุดรายวันทั้งหมด ตาม Blueprint AS/400 (GLR222C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog14_6": {
    "code": "PROG14_6",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "บันทึกข้อมูล",
    "title": "ขั้นตอนของการห้ามแก้ไขข้อมูล",
    "fullTitle": "ขั้นตอนของการห้ามแก้ไขข้อมูล",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม ขั้นตอนของการห้ามแก้ไขข้อมูล ตาม Blueprint AS/400 (PROG14_6)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr310c": {
    "code": "GLR310C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงาน",
    "title": "รายงานบัญชีแยกประเภทประจำเดือน",
    "fullTitle": "รายงานบัญชีแยกประเภทประจำเดือน (GLR310C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKGMM51",
    "sourceMember": "GLSRC_members\\GLR310S.src",
    "description": "โปรแกรม รายงานบัญชีแยกประเภทประจำเดือน ตาม Blueprint AS/400 (GLR310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr312c": {
    "code": "GLR312C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงาน",
    "title": "รายงานบัญชีแยกประเภทประจำเดือน แยกตามรหัสเจ้าหนี้และลูกหนี้",
    "fullTitle": "รายงานบัญชีแยกประเภทประจำเดือน แยกตามรหัสเจ้าหนี้และลูกหนี้ (GLR312C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKGMM75",
    "sourceMember": "GLSRC_members\\GLR312S.src",
    "description": "โปรแกรม รายงานบัญชีแยกประเภทประจำเดือน แยกตามรหัสเจ้าหนี้และลูกหนี้ ตาม Blueprint AS/400 (GLR312C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr320c": {
    "code": "GLR320C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงาน",
    "title": "รายงานบัญชีแยกประเภทประจำเดือน แยกตามสมุดรายวัน",
    "fullTitle": "รายงานบัญชีแยกประเภทประจำเดือน แยกตามสมุดรายวัน (GLR320C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKGT161",
    "sourceMember": "GLSRC_members\\GLR320S.src",
    "description": "โปรแกรม รายงานบัญชีแยกประเภทประจำเดือน แยกตามสมุดรายวัน ตาม Blueprint AS/400 (GLR320C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr330c": {
    "code": "GLR330C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงาน",
    "title": "รายงานงบทดลองแยกตามแผนกและรหัสบัญชี",
    "fullTitle": "รายงานงบทดลองแยกตามแผนกและรหัสบัญชี (GLR330C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKTYY51",
    "sourceMember": "GLSRC_members\\GLR330S.src",
    "description": "โปรแกรม รายงานงบทดลองแยกตามแผนกและรหัสบัญชี ตาม Blueprint AS/400 (GLR330C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr340c": {
    "code": "GLR340C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงาน",
    "title": "รายงานงบทดลองแยกตามบริษัทและรหัสบัญชี",
    "fullTitle": "รายงานงบทดลองแยกตามบริษัทและรหัสบัญชี (GLR340C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKTYY52",
    "sourceMember": "GLSRC_members\\GLR340S.src",
    "description": "โปรแกรม รายงานงบทดลองแยกตามบริษัทและรหัสบัญชี ตาม Blueprint AS/400 (GLR340C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog14_12": {
    "code": "PROG14_12",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงาน",
    "title": "รายงานงบทดลองแยกตามบริษัท",
    "fullTitle": "รายงานงบทดลองแยกตามบริษัท (การจัดกลุ่มแผนก) (GLR350C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม รายงานงบทดลองแยกตามบริษัท ตาม Blueprint AS/400 (PROG14_12)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr370c": {
    "code": "GLR370C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงาน",
    "title": "รายงาน งบทดลอง แยกตามแผนก ทั้งปี",
    "fullTitle": "รายงาน งบทดลอง แยกตามแผนก ทั้งปี (GLR370C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKTYY52",
    "sourceMember": "GLSRC_members\\GLR370S.src",
    "description": "โปรแกรม รายงาน งบทดลอง แยกตามแผนก ทั้งปี ตาม Blueprint AS/400 (GLR370C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr372c": {
    "code": "GLR372C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงาน",
    "title": "รายงาน งบทดลอง ทั้งปี เปรียบเทียบงบประมาณ",
    "fullTitle": "รายงาน งบทดลอง ทั้งปี เปรียบเทียบงบประมาณ (GLR372C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKTYY52",
    "sourceMember": "GLSRC_members\\GLR372S.src",
    "description": "โปรแกรม รายงาน งบทดลอง ทั้งปี เปรียบเทียบงบประมาณ ตาม Blueprint AS/400 (GLR372C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glq110c": {
    "code": "GLQ110C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "สอบถามข้อมูล",
    "title": "สอบถามข้อมูลระบบบัญชี",
    "fullTitle": "สอบถามข้อมูลระบบบัญชี (GLQ110C)",
    "type": "INQUIRY",
    "as400Table": "iszdta.GLQ110S",
    "sourceMember": "GLSRC_members\\GLQ110S.src",
    "description": "โปรแกรม สอบถามข้อมูลระบบบัญชี ตาม Blueprint AS/400 (GLQ110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glp110c": {
    "code": "GLP110C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "การปิดสิ้นเดือน",
    "title": "ประมวลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง",
    "fullTitle": "ประมวลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง (GLP110C)",
    "type": "CLP",
    "as400Table": "iszdta.GSKTYY",
    "sourceMember": "GLSRC_members\\GLP110S.src",
    "description": "โปรแกรม ประมวลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง ตาม Blueprint AS/400 (GLP110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glp120c": {
    "code": "GLP120C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "การปิดสิ้นเดือน",
    "title": "ประมวลข้อมูลสินค้าคงเหลือปลายงวดไปงบทดลอง",
    "fullTitle": "ประมวลข้อมูลสินค้าคงเหลือปลายงวดไปงบทดลอง (GLP120C)",
    "type": "CLP",
    "as400Table": "iszdta.BIKIM501",
    "sourceMember": "GLSRC_members\\GLP120S.src",
    "description": "โปรแกรม ประมวลข้อมูลสินค้าคงเหลือปลายงวดไปงบทดลอง ตาม Blueprint AS/400 (GLP120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog14_18": {
    "code": "PROG14_18",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "การปิดสิ้นปี",
    "title": "โอนบัญชีรายได้และค่าใช้จ่ายเข้าบัญชีกำไรสะสม",
    "fullTitle": "โอนบัญชีรายได้และค่าใช้จ่ายเข้าบัญชีกำไร(ขาดทุน)สะสม (GLP420C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม โอนบัญชีรายได้และค่าใช้จ่ายเข้าบัญชีกำไรสะสม ตาม Blueprint AS/400 (PROG14_18)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glp430c": {
    "code": "GLP430C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "การปิดสิ้นปี",
    "title": "โอนเข้ายอดยกมาของปีถัดไป",
    "fullTitle": "โอนเข้ายอดยกมาของปีถัดไป (GLP430C)",
    "type": "CLP",
    "as400Table": "iszdta.GSKTYY51",
    "sourceMember": "GLSRC_members\\GLP430S.src",
    "description": "โปรแกรม โอนเข้ายอดยกมาของปีถัดไป ตาม Blueprint AS/400 (GLP430C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr410c": {
    "code": "GLR410C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "การปิดสิ้นปี",
    "title": "รายงานบัญชีแยกประเภททั้งปี",
    "fullTitle": "รายงานบัญชีแยกประเภททั้งปี (GLR410C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKGMM01",
    "sourceMember": "GLSRC_members\\GLR410S.src",
    "description": "โปรแกรม รายงานบัญชีแยกประเภททั้งปี ตาม Blueprint AS/400 (GLR410C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm110c": {
    "code": "GLM110C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกข้อมูลรหัสหลักของระบบ",
    "fullTitle": "บันทึกข้อมูลรหัสหลักของระบบ (GLM110C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM110S",
    "sourceMember": "GLSRC_members\\GLM110S.src",
    "description": "โปรแกรม บันทึกข้อมูลรหัสหลักของระบบ ตาม Blueprint AS/400 (GLM110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm120c": {
    "code": "GLM120C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกแผนผังขององค์กร",
    "fullTitle": "บันทึกแผนผังขององค์กร (GLM120C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM120S",
    "sourceMember": "GLSRC_members\\GLM120S.src",
    "description": "โปรแกรม บันทึกแผนผังขององค์กร ตาม Blueprint AS/400 (GLM120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm130c": {
    "code": "GLM130C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกแผนผังของรหัสบัญชี",
    "fullTitle": "บันทึกแผนผังของรหัสบัญชี (GLM130C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM130S",
    "sourceMember": "GLSRC_members\\GLM130S.src",
    "description": "โปรแกรม บันทึกแผนผังของรหัสบัญชี ตาม Blueprint AS/400 (GLM130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm140c": {
    "code": "GLM140C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกค่างบประมาณ",
    "fullTitle": "บันทึกค่างบประมาณ (GLM140C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM140S",
    "sourceMember": "GLSRC_members\\GLM140S.src",
    "description": "โปรแกรม บันทึกค่างบประมาณ ตาม Blueprint AS/400 (GLM140C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm150c": {
    "code": "GLM150C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกยอดยกมาต้นงวด",
    "fullTitle": "บันทึกยอดยกมาต้นงวด (GLM150C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM150S",
    "sourceMember": "GLSRC_members\\GLM150S.src",
    "description": "โปรแกรม บันทึกยอดยกมาต้นงวด ตาม Blueprint AS/400 (GLM150C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm160c": {
    "code": "GLM160C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกข้อมูลเชื่อมระหว่างระบบลูกหนี้กับระบบบัญชี",
    "fullTitle": "บันทึกข้อมูลเชื่อมระหว่างระบบลูกหนี้กับระบบบัญชี (GLM160C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM160S",
    "sourceMember": "GLSRC_members\\GLM160S.src",
    "description": "โปรแกรม บันทึกข้อมูลเชื่อมระหว่างระบบลูกหนี้กับระบบบัญชี ตาม Blueprint AS/400 (GLM160C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm170c": {
    "code": "GLM170C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกข้อมูลเชื่อมระหว่างระบบเจ้าหนี้กับระบบบัญชี",
    "fullTitle": "บันทึกข้อมูลเชื่อมระหว่างระบบเจ้าหนี้กับระบบบัญชี (GLM170C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM170S",
    "sourceMember": "GLSRC_members\\GLM170S.src",
    "description": "โปรแกรม บันทึกข้อมูลเชื่อมระหว่างระบบเจ้าหนี้กับระบบบัญชี ตาม Blueprint AS/400 (GLM170C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog14_28": {
    "code": "PROG14_28",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกข้อมูลเชื่อมระหว่างรหัสสินค้ากับระบบบัญชี",
    "fullTitle": "บันทึกข้อมูลเชื่อมระหว่างรหัสสินค้า(จัดซื้อ)กับระบบบัญชี (GLM180C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม บันทึกข้อมูลเชื่อมระหว่างรหัสสินค้ากับระบบบัญชี ตาม Blueprint AS/400 (PROG14_28)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog14_29": {
    "code": "PROG14_29",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกข้อมูลเชื่อมระหว่างรหัสสินค้ากับระบบบัญชี",
    "fullTitle": "บันทึกข้อมูลเชื่อมระหว่างรหัสสินค้า(ขาย)กับระบบบัญชี (GLM181C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม บันทึกข้อมูลเชื่อมระหว่างรหัสสินค้ากับระบบบัญชี ตาม Blueprint AS/400 (PROG14_29)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm200c": {
    "code": "GLM200C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกข้อมุลสินค้าคงเหลือกับระบบบัญชี",
    "fullTitle": "บันทึกข้อมุลสินค้าคงเหลือกับระบบบัญชี (GLM200C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM200S",
    "sourceMember": "GLSRC_members\\GLM200S.src",
    "description": "โปรแกรม บันทึกข้อมุลสินค้าคงเหลือกับระบบบัญชี ตาม Blueprint AS/400 (GLM200C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm220c": {
    "code": "GLM220C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "กำหนดค่าเริ่มต้นระบบ",
    "title": "บันทึกเชื่อมประเภทเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี",
    "fullTitle": "บันทึกเชื่อมประเภทเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี (GLM220C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM220S",
    "sourceMember": "GLSRC_members\\GLM220S.src",
    "description": "โปรแกรม บันทึกเชื่อมประเภทเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี ตาม Blueprint AS/400 (GLM220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr110c": {
    "code": "GLR110C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานข้อมูลรหัสหลักของระบบ",
    "fullTitle": "รายงานข้อมูลรหัสหลักของระบบ (GLR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKCDE02",
    "sourceMember": "GLSRC_members\\GLR110S.src",
    "description": "โปรแกรม รายงานข้อมูลรหัสหลักของระบบ ตาม Blueprint AS/400 (GLR110C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr120c": {
    "code": "GLR120C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานแผนผังขององค์กร",
    "fullTitle": "รายงานแผนผังขององค์กร (GLR120C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKORG",
    "sourceMember": "GLSRC_members\\GLR120S.src",
    "description": "โปรแกรม รายงานแผนผังขององค์กร ตาม Blueprint AS/400 (GLR120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr130c": {
    "code": "GLR130C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานแผนผังของรหัสบัญชี",
    "fullTitle": "รายงานแผนผังของรหัสบัญชี (GLR130C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKAC152",
    "sourceMember": "GLSRC_members\\GLR130S.src",
    "description": "โปรแกรม รายงานแผนผังของรหัสบัญชี ตาม Blueprint AS/400 (GLR130C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr140c": {
    "code": "GLR140C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานค่างบประมาณ",
    "fullTitle": "รายงานค่างบประมาณ (GLR140C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKBYY",
    "sourceMember": "GLSRC_members\\GLR140S.src",
    "description": "โปรแกรม รายงานค่างบประมาณ ตาม Blueprint AS/400 (GLR140C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr150c": {
    "code": "GLR150C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานยอดยกมาต้นงวด",
    "fullTitle": "รายงานยอดยกมาต้นงวด (GLR150C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKTYY52",
    "sourceMember": "GLSRC_members\\GLR150S.src",
    "description": "โปรแกรม รายงานยอดยกมาต้นงวด ตาม Blueprint AS/400 (GLR150C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr160c": {
    "code": "GLR160C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานข้อมูลเชื่อมระหว่างระบบลูกหนี้กับระบบบัญชี",
    "fullTitle": "รายงานข้อมูลเชื่อมระหว่างระบบลูกหนี้กับระบบบัญชี (GLR160C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKCM202",
    "sourceMember": "GLSRC_members\\GLR160S.src",
    "description": "โปรแกรม รายงานข้อมูลเชื่อมระหว่างระบบลูกหนี้กับระบบบัญชี ตาม Blueprint AS/400 (GLR160C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr170c": {
    "code": "GLR170C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานข้อมูลเชื่อมระหว่างระบบเจ้าหนี้กับระบบบัญชี",
    "fullTitle": "รายงานข้อมูลเชื่อมระหว่างระบบเจ้าหนี้กับระบบบัญชี (GLR170C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKVM202",
    "sourceMember": "GLSRC_members\\GLR170S.src",
    "description": "โปรแกรม รายงานข้อมูลเชื่อมระหว่างระบบเจ้าหนี้กับระบบบัญชี ตาม Blueprint AS/400 (GLR170C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog14_39": {
    "code": "PROG14_39",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานข้อมูลเชื่อมระหว่างรหัสสินค้ากับระบบบัญชี",
    "fullTitle": "รายงานข้อมูลเชื่อมระหว่างรหัสสินค้า(จัดซื้อ)กับระบบบัญชี (GLR180C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม รายงานข้อมูลเชื่อมระหว่างรหัสสินค้ากับระบบบัญชี ตาม Blueprint AS/400 (PROG14_39)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "prog14_40": {
    "code": "PROG14_40",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานข้อมูลเชื่อมระหว่างรหัสสินค้ากับระบบบัญชี",
    "fullTitle": "รายงานข้อมูลเชื่อมระหว่างรหัสสินค้า(ขาย)กับระบบบัญชี (GLR181C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม รายงานข้อมูลเชื่อมระหว่างรหัสสินค้ากับระบบบัญชี ตาม Blueprint AS/400 (PROG14_40)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr200c": {
    "code": "GLR200C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานข้อมุลสินค้าคงเหลือกับระบบบัญชี",
    "fullTitle": "รายงานข้อมุลสินค้าคงเหลือกับระบบบัญชี (GLR200C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม รายงานข้อมุลสินค้าคงเหลือกับระบบบัญชี ตาม Blueprint AS/400 (GLR200C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sys14_glr220c": {
    "code": "GLR220C",
    "systemNumber": 14,
    "systemName": "ระบบบัญชี",
    "systemKey": "gl",
    "category": "รายงานค่าเริ่มต้นระบบ",
    "title": "รายงานเชื่อมระหว่างชนิดความเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี",
    "fullTitle": "รายงานเชื่อมระหว่างชนิดความเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี (GLR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKGT153",
    "sourceMember": "GLSRC_members\\GLR220S.src",
    "description": "โปรแกรม รายงานเชื่อมระหว่างชนิดความเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี ตาม Blueprint AS/400 (GLR220C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "jv_no",
            "label": "เลขที่ใบสำคัญ (JV/PV/RV)",
            "as400Field": "DOCGL1",
            "format": "text"
        },
        {
            "key": "jv_date",
            "label": "วันที่บันทึกบัญชี",
            "as400Field": "DTEGL1",
            "format": "date"
        },
        {
            "key": "acc_code",
            "label": "รหัสบัญชี",
            "as400Field": "ACCGL1",
            "format": "text"
        },
        {
            "key": "acc_name",
            "label": "ชื่อบัญชีแยกประเภท",
            "format": "text"
        },
        {
            "key": "dept_code",
            "label": "แผนก",
            "as400Field": "DPTGL1",
            "format": "text"
        },
        {
            "key": "description",
            "label": "คำอธิบายรายการ",
            "as400Field": "DESGL1",
            "format": "text"
        },
        {
            "key": "debit_amount",
            "label": "เดบิต (Debit)",
            "as400Field": "DR_GL1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "credit_amount",
            "label": "เครดิต (Credit)",
            "as400Field": "CR_GL1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnm110c": {
    "code": "FNM110C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "กำหนดรูปแบบรายงาน",
    "title": "บันทึกข้อความหน้ารูปแบบรายงาน",
    "fullTitle": "บันทึกข้อความหน้ารูปแบบรายงาน (FNM110C)",
    "type": "DSPF",
    "as400Table": "iszdta.FNM110S",
    "sourceMember": "GLSRC_members\\FNM110S.src",
    "description": "โปรแกรม บันทึกข้อความหน้ารูปแบบรายงาน ตาม Blueprint AS/400 (FNM110C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnm120c": {
    "code": "FNM120C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "กำหนดรูปแบบรายงาน",
    "title": "บันทึกรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน",
    "fullTitle": "บันทึกรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน (FNM120C)",
    "type": "DSPF",
    "as400Table": "iszdta.FNM120S",
    "sourceMember": "GLSRC_members\\FNM120S.src",
    "description": "โปรแกรม บันทึกรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน ตาม Blueprint AS/400 (FNM120C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnm130c": {
    "code": "FNM130C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "กำหนดรูปแบบรายงาน",
    "title": "บันทึกบรรทัดรายงานยอดรวม",
    "fullTitle": "บันทึกบรรทัดรายงานยอดรวม (FNM130C)",
    "type": "DSPF",
    "as400Table": "iszdta.FNM130S",
    "sourceMember": "GLSRC_members\\FNM130S.src",
    "description": "โปรแกรม บันทึกบรรทัดรายงานยอดรวม ตาม Blueprint AS/400 (FNM130C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnm140c": {
    "code": "FNM140C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "กำหนดรูปแบบรายงาน",
    "title": "คัดลอกสูตรจากหน้างบแรกไปเป็นวิเคราะห์รูปแบบต่อไป",
    "fullTitle": "คัดลอกสูตรจากหน้างบแรกไปเป็นวิเคราะห์รูปแบบต่อไป (FNM140C)",
    "type": "DSPF",
    "as400Table": "iszdta.FNM140S",
    "sourceMember": "GLSRC_members\\FNM140S.src",
    "description": "โปรแกรม คัดลอกสูตรจากหน้างบแรกไปเป็นวิเคราะห์รูปแบบต่อไป ตาม Blueprint AS/400 (FNM140C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnm150c": {
    "code": "FNM150C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "กำหนดรูปแบบรายงาน",
    "title": "บันทึก %การปันส่วนของรายได้และค่าใช้จ่าย",
    "fullTitle": "บันทึก %การปันส่วนของรายได้และค่าใช้จ่าย (FNM150C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม บันทึก %การปันส่วนของรายได้และค่าใช้จ่าย ตาม Blueprint AS/400 (FNM150C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr110c": {
    "code": "FNR110C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "กำหนดรูปแบบรายงาน",
    "title": "รายงานข้อความหน้ารูปแบบรายงาน",
    "fullTitle": "รายงานข้อความหน้ารูปแบบรายงาน (FNR110C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKR1251",
    "sourceMember": "GLSRC_members\\FNR110S.src",
    "description": "โปรแกรม รายงานข้อความหน้ารูปแบบรายงาน ตาม Blueprint AS/400 (FNR110C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr120c": {
    "code": "FNR120C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "กำหนดรูปแบบรายงาน",
    "title": "รายงานรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน",
    "fullTitle": "รายงานรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน (FNR120C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKRM251",
    "sourceMember": "GLSRC_members\\FNR120S.src",
    "description": "โปรแกรม รายงานรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน ตาม Blueprint AS/400 (FNR120C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr130c": {
    "code": "FNR130C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "กำหนดรูปแบบรายงาน",
    "title": "รายงานบรรทัดรายงานยอดรวม",
    "fullTitle": "รายงานบรรทัดรายงานยอดรวม (FNR130C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKRM351",
    "sourceMember": "GLSRC_members\\FNR130S.src",
    "description": "โปรแกรม รายงานบรรทัดรายงานยอดรวม ตาม Blueprint AS/400 (FNR130C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnm210c": {
    "code": "FNM210C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "คำนวณ",
    "title": "กำหนดรูปแบบรายงานที่ต้องการคำนวณ",
    "fullTitle": "กำหนดรูปแบบรายงานที่ต้องการคำนวณ (FNM210C)",
    "type": "DSPF",
    "as400Table": "iszdta.FNM210S",
    "sourceMember": "GLSRC_members\\FNM210S.src",
    "description": "โปรแกรม กำหนดรูปแบบรายงานที่ต้องการคำนวณ ตาม Blueprint AS/400 (FNM210C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr210c": {
    "code": "FNR210C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "คำนวณ",
    "title": "รายงานรูปแบบรายงานที่ต้องการคำนวณ",
    "fullTitle": "รายงานรูปแบบรายงานที่ต้องการคำนวณ (FNR210C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKRB1",
    "sourceMember": "GLSRC_members\\FNR210S.src",
    "description": "โปรแกรม รายงานรูปแบบรายงานที่ต้องการคำนวณ ตาม Blueprint AS/400 (FNR210C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnp210c": {
    "code": "FNP210C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "คำนวณ",
    "title": "เตรียมสร้างรูปแบบรายงานก่อนคำนวณ",
    "fullTitle": "เตรียมสร้างรูปแบบรายงานก่อนคำนวณ (FNP210C)",
    "type": "CLP",
    "as400Table": "iszdta.GSKRB151",
    "sourceMember": "GLSRC_members\\FNP210S.src",
    "description": "โปรแกรม เตรียมสร้างรูปแบบรายงานก่อนคำนวณ ตาม Blueprint AS/400 (FNP210C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnp220c": {
    "code": "FNP220C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "คำนวณ",
    "title": "คัดลอกงบทดลองจริงไปยังกระดาษทำการ",
    "fullTitle": "คัดลอกงบทดลองจริงไปยังกระดาษทำการ (FNP220C)",
    "type": "CLP",
    "as400Table": "iszdta.GSKTYY",
    "sourceMember": "GLSRC_members\\FNP220S.src",
    "description": "โปรแกรม คัดลอกงบทดลองจริงไปยังกระดาษทำการ ตาม Blueprint AS/400 (FNP220C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnm220c": {
    "code": "FNM220C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "คำนวณ",
    "title": "ปรับปรุงแก้ไขตัวเลขบนกระดาษทำการ",
    "fullTitle": "ปรับปรุงแก้ไขตัวเลขบนกระดาษทำการ (FNM220C)",
    "type": "DSPF",
    "as400Table": "iszdta.FNM220S",
    "sourceMember": "GLSRC_members\\FNM220S.src",
    "description": "โปรแกรม ปรับปรุงแก้ไขตัวเลขบนกระดาษทำการ ตาม Blueprint AS/400 (FNM220C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr220c": {
    "code": "FNR220C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "คำนวณ",
    "title": "รายงานงบทดลองภายหลังปรับปรุง",
    "fullTitle": "รายงานงบทดลองภายหลังปรับปรุง (FNR220C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKTMM01",
    "sourceMember": "GLSRC_members\\FNR220S.src",
    "description": "โปรแกรม รายงานงบทดลองภายหลังปรับปรุง ตาม Blueprint AS/400 (FNR220C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnp230c": {
    "code": "FNP230C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "คำนวณ",
    "title": "คำนวณงบทดลองหลังปรับปรุง สู่รูปแบบรายงานที่กำหนด",
    "fullTitle": "คำนวณงบทดลองหลังปรับปรุง สู่รูปแบบรายงานที่กำหนด (FNP230C)",
    "type": "CLP",
    "as400Table": "iszdta.GSKFM151",
    "sourceMember": "GLSRC_members\\FNP230S.src",
    "description": "โปรแกรม คำนวณงบทดลองหลังปรับปรุง สู่รูปแบบรายงานที่กำหนด ตาม Blueprint AS/400 (FNP230C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr310c": {
    "code": "FNR310C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "ระหว่างเดือนปัจจุบัน.....เดือนที่แล้ว",
    "fullTitle": "ระหว่างเดือนปัจจุบัน.....เดือนที่แล้ว (FNR310C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM154",
    "sourceMember": "GLSRC_members\\FNR310S.src",
    "description": "โปรแกรม ระหว่างเดือนปัจจุบัน.....เดือนที่แล้ว ตาม Blueprint AS/400 (FNR310C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr320c": {
    "code": "FNR320C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "เดือนปัจจุบัน,งบประมาณ,ผลต่าง,%...สะสมทั้งปี,งบประมาณ,ผลต่าง,%",
    "fullTitle": "เดือนปัจจุบัน,งบประมาณ,ผลต่าง,%...สะสมทั้งปี,งบประมาณ,ผลต่าง,% (FNR320C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM254",
    "sourceMember": "GLSRC_members\\FNR320S.src",
    "description": "โปรแกรม เดือนปัจจุบัน,งบประมาณ,ผลต่าง,%...สะสมทั้งปี,งบประมาณ,ผลต่าง,% ตาม Blueprint AS/400 (FNR320C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr330c": {
    "code": "FNR330C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "เดือนปัจจุบัน,%,งบประมาณ,%...สะสมทั้งปี,%,งบประมาณ,%",
    "fullTitle": "เดือนปัจจุบัน,%,งบประมาณ,%...สะสมทั้งปี,%,งบประมาณ,% (FNR330C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM354",
    "sourceMember": "GLSRC_members\\FNR330S.src",
    "description": "โปรแกรม เดือนปัจจุบัน,%,งบประมาณ,%...สะสมทั้งปี,%,งบประมาณ,% ตาม Blueprint AS/400 (FNR330C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr340c": {
    "code": "FNR340C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "เดือนปัจจุบัน1,2,ผลต่าง,%...สะสมทั้งปี1,2,ผลต่าง,%",
    "fullTitle": "เดือนปัจจุบัน1,2,ผลต่าง,%...สะสมทั้งปี1,2,ผลต่าง,% (FNR340C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM454",
    "sourceMember": "GLSRC_members\\FNR340S.src",
    "description": "โปรแกรม เดือนปัจจุบัน1,2,ผลต่าง,%...สะสมทั้งปี1,2,ผลต่าง,% ตาม Blueprint AS/400 (FNR340C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr350c": {
    "code": "FNR350C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "เดือนปัจจุบัน-งบประมาณ,%,เดือนปัจจุบัน,%....สะสมทั้งปี-งบประมาณ,%,ปีปัจจุบัน,%",
    "fullTitle": "เดือนปัจจุบัน-งบประมาณ,%,เดือนปัจจุบัน,%....สะสมทั้งปี-งบประมาณ,%,ปีปัจจุบัน,% (FNR350C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM554",
    "sourceMember": "GLSRC_members\\FNR350S.src",
    "description": "โปรแกรม เดือนปัจจุบัน-งบประมาณ,%,เดือนปัจจุบัน,%....สะสมทั้งปี-งบประมาณ,%,ปีปัจจุบัน,% ตาม Blueprint AS/400 (FNR350C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr360c": {
    "code": "FNR360C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "%จำนวนเงิน1,%จำนวนเงิน2,%จำนวนเงิน3,%จำนวนเงิน4,%จำนวนเงิน5",
    "fullTitle": "%จำนวนเงิน1,%จำนวนเงิน2,%จำนวนเงิน3,%จำนวนเงิน4,%จำนวนเงิน5 (FNR360C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM654",
    "sourceMember": "GLSRC_members\\FNR360S.src",
    "description": "โปรแกรม %จำนวนเงิน1,%จำนวนเงิน2,%จำนวนเงิน3,%จำนวนเงิน4,%จำนวนเงิน5 ตาม Blueprint AS/400 (FNR360C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr370c": {
    "code": "FNR370C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "สะสม,%,สะสม-ต้นงวด,%,สะสมปีที่แล้ว,%,ผลต่างปีที่แล้ว%,ผลต่างต้นงวด%",
    "fullTitle": "สะสม,%,สะสม-ต้นงวด,%,สะสมปีที่แล้ว,%,ผลต่างปีที่แล้ว%,ผลต่างต้นงวด% (FNR370C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM754",
    "sourceMember": "GLSRC_members\\FNR370S.src",
    "description": "โปรแกรม สะสม,%,สะสม-ต้นงวด,%,สะสมปีที่แล้ว,%,ผลต่างปีที่แล้ว%,ผลต่างต้นงวด% ตาม Blueprint AS/400 (FNR370C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr380c": {
    "code": "FNR380C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "สะสม%,งบประมาณ%,ปีที่แล้ว,%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว%",
    "fullTitle": "สะสม%,งบประมาณ%,ปีที่แล้ว,%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว% (FNR380C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM854",
    "sourceMember": "GLSRC_members\\FNR380S.src",
    "description": "โปรแกรม สะสม%,งบประมาณ%,ปีที่แล้ว,%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว% ตาม Blueprint AS/400 (FNR380C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnr390c": {
    "code": "FNR390C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "รูปแบบรายงาน",
    "title": "เดือนปัจจุบัน,งบประมาณ%,ปีที่แล้ว%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว%",
    "fullTitle": "เดือนปัจจุบัน,งบประมาณ%,ปีที่แล้ว%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว% (FNR390C)",
    "type": "PRTF",
    "as400Table": "iszdta.GSKFM954",
    "sourceMember": "GLSRC_members\\FNR390S.src",
    "description": "โปรแกรม เดือนปัจจุบัน,งบประมาณ%,ปีที่แล้ว%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว% ตาม Blueprint AS/400 (FNR390C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnp310c": {
    "code": "FNP310C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "ปิดสิ้นเดือน",
    "title": "คัดลอกรูปแบบรายงานเข้าสู่แฟ้มประจำเดือนแต่ละชุด",
    "fullTitle": "คัดลอกรูปแบบรายงานเข้าสู่แฟ้มประจำเดือนแต่ละชุด (FNP310C)",
    "type": "CLP",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": "GLSRC_members\\FNP310S.src",
    "description": "โปรแกรม คัดลอกรูปแบบรายงานเข้าสู่แฟ้มประจำเดือนแต่ละชุด ตาม Blueprint AS/400 (FNP310C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnp320c": {
    "code": "FNP320C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "ปิดสิ้นเดือน",
    "title": "คัดลอกสูตรการคำนวณของรายงานเข้าสู่ Diskette",
    "fullTitle": "คัดลอกสูตรการคำนวณของรายงานเข้าสู่ Diskette (FNP320C)",
    "type": "CLP",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": "GLSRC_members\\FNP320S.src",
    "description": "โปรแกรม คัดลอกสูตรการคำนวณของรายงานเข้าสู่ Diskette ตาม Blueprint AS/400 (FNP320C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "fnp330c": {
    "code": "FNP330C",
    "systemNumber": 15,
    "systemName": "ระบบการเงิน",
    "systemKey": "finance",
    "category": "ปิดสิ้นปี",
    "title": "คัดลอกรูปแบบรายงานเข้าสู่แฟ้มประจำปี",
    "fullTitle": "คัดลอกรูปแบบรายงานเข้าสู่แฟ้มประจำปี (FNP330C)",
    "type": "CLP",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": null,
    "description": "โปรแกรม คัดลอกรูปแบบรายงานเข้าสู่แฟ้มประจำปี ตาม Blueprint AS/400 (FNP330C)",
    "columns": [
        {
            "key": "line_no",
            "label": "ลำดับบรรทัด",
            "as400Field": "LINFN1",
            "format": "text",
            "width": "w-20"
        },
        {
            "key": "title",
            "label": "รายการในงบการเงิน",
            "as400Field": "TITFN1",
            "format": "text"
        },
        {
            "key": "acc_range",
            "label": "ช่วงรหัสบัญชีที่ผูก",
            "as400Field": "RNGFN1",
            "format": "text"
        },
        {
            "key": "formula",
            "label": "สูตรการคำนวณ",
            "as400Field": "FORFN1",
            "format": "badge"
        },
        {
            "key": "curr_month",
            "label": "เดือนปัจจุบัน",
            "as400Field": "AMT01",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_month",
            "label": "เดือนก่อนหน้า",
            "as400Field": "AMT02",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance",
            "label": "ผลต่าง (Variance)",
            "as400Field": "DIFF",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "variance_pct",
            "label": "% ผลต่าง",
            "as400Field": "PCT",
            "format": "badge",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm190c": {
    "code": "GLM190C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก ยอดค่าเสื่อมสะสมคงค้างของระบบทรัพย์สิน",
    "fullTitle": "บันทึก ยอดค่าเสื่อมสะสมคงค้างของระบบทรัพย์สิน (GLM190C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM190S",
    "sourceMember": "GLSRC_members\\GLM190S.src",
    "description": "โปรแกรม บันทึก ยอดค่าเสื่อมสะสมคงค้างของระบบทรัพย์สิน ตาม Blueprint AS/400 (GLM190C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm320c": {
    "code": "GLM320C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข การตัดทรัพย์สินเสียหาย",
    "fullTitle": "บันทึก/แก้ไข การตัดทรัพย์สินเสียหาย (GLM320C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM320S",
    "sourceMember": "GLSRC_members\\GLM320S.src",
    "description": "โปรแกรม บันทึก/แก้ไข การตัดทรัพย์สินเสียหาย ตาม Blueprint AS/400 (GLM320C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm330c": {
    "code": "GLM330C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข การขายทรัพย์สิน",
    "fullTitle": "บันทึก/แก้ไข การขายทรัพย์สิน (GLM330C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM330S",
    "sourceMember": "GLSRC_members\\GLM330S.src",
    "description": "โปรแกรม บันทึก/แก้ไข การขายทรัพย์สิน ตาม Blueprint AS/400 (GLM330C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm340c": {
    "code": "GLM340C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข การบริจาคทรัพย์สิน",
    "fullTitle": "บันทึก/แก้ไข การบริจาคทรัพย์สิน  (GLM340C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM340S",
    "sourceMember": "GLSRC_members\\GLM340S.src",
    "description": "โปรแกรม บันทึก/แก้ไข การบริจาคทรัพย์สิน ตาม Blueprint AS/400 (GLM340C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glm310c": {
    "code": "GLM310C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "บันทึกข้อมูล",
    "title": "บันทึก/แก้ไข การโอน ทรัพย์สินระหว่างสาขา",
    "fullTitle": "บันทึก/แก้ไข การโอน ทรัพย์สินระหว่างสาขา (GLM310C)",
    "type": "DSPF",
    "as400Table": "iszdta.GLM310S",
    "sourceMember": "GLSRC_members\\GLM310S.src",
    "description": "โปรแกรม บันทึก/แก้ไข การโอน ทรัพย์สินระหว่างสาขา ตาม Blueprint AS/400 (GLM310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr530c": {
    "code": "GLR530C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "รายงาน",
    "title": "รายงาน ทะเบียนทรัพย์สิน",
    "fullTitle": "รายงาน ทะเบียนทรัพย์สิน (GLR530C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAS225",
    "sourceMember": "GLSRC_members\\GLR530S.src",
    "description": "โปรแกรม รายงาน ทะเบียนทรัพย์สิน ตาม Blueprint AS/400 (GLR530C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr520c": {
    "code": "GLR520C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "รายงาน",
    "title": "รายงาน สรุปค่าเสื่อมสะสม",
    "fullTitle": "รายงาน สรุปค่าเสื่อมสะสม (GLR520C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAS151",
    "sourceMember": "GLSRC_members\\GLR520S.src",
    "description": "โปรแกรม รายงาน สรุปค่าเสื่อมสะสม ตาม Blueprint AS/400 (GLR520C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr510c": {
    "code": "GLR510C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "รายงาน",
    "title": "รายงาน รายละเอียดค่าเสื่อมสะสม",
    "fullTitle": "รายงาน รายละเอียดค่าเสื่อมสะสม (GLR510C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAS156",
    "sourceMember": "GLSRC_members\\GLR510S.src",
    "description": "โปรแกรม รายงาน รายละเอียดค่าเสื่อมสะสม ตาม Blueprint AS/400 (GLR510C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr540c": {
    "code": "GLR540C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "รายงาน",
    "title": "รายงาน ประเภทเคลื่อนไหวทรัพย์สิน",
    "fullTitle": "รายงาน ประเภทเคลื่อนไหวทรัพย์สิน (GLR540C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAS212",
    "sourceMember": "GLSRC_members\\GLR540S.src",
    "description": "โปรแกรม รายงาน ประเภทเคลื่อนไหวทรัพย์สิน ตาม Blueprint AS/400 (GLR540C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glr560c": {
    "code": "GLR560C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "รายงาน",
    "title": "รายงาน ผลกำไร/ขาดทุน การขายทรัพย์สิน",
    "fullTitle": "รายงาน ผลกำไร/ขาดทุน การขายทรัพย์สิน (GLR560C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKAS214",
    "sourceMember": "GLSRC_members\\GLR560S.src",
    "description": "โปรแกรม รายงาน ผลกำไร/ขาดทุน การขายทรัพย์สิน ตาม Blueprint AS/400 (GLR560C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "glp610c": {
    "code": "GLP610C",
    "systemNumber": 16,
    "systemName": "ระบบทรัพย์สิน",
    "systemKey": "assets",
    "category": "รายงาน",
    "title": "ประมวลผล ระบบทรัพย์สิน เข้าระบบบัญชี - สิ้นเดือน",
    "fullTitle": "ประมวลผล ระบบทรัพย์สิน เข้าระบบบัญชี - สิ้นเดือน  (GLP610C)",
    "type": "CLP",
    "as400Table": "iszdta.BIKAS158",
    "sourceMember": "GLSRC_members\\GLP610S.src",
    "description": "โปรแกรม ประมวลผล ระบบทรัพย์สิน เข้าระบบบัญชี - สิ้นเดือน ตาม Blueprint AS/400 (GLP610C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "asset_code",
            "label": "รหัสทรัพย์สิน",
            "as400Field": "ASTAS1",
            "format": "text"
        },
        {
            "key": "asset_name",
            "label": "ชื่อทรัพย์สิน/อุปกรณ์",
            "as400Field": "DESAS1",
            "format": "text"
        },
        {
            "key": "acq_date",
            "label": "วันที่ได้มา",
            "as400Field": "DTEAS1",
            "format": "date"
        },
        {
            "key": "branch",
            "label": "สาขา/ที่ตั้ง",
            "as400Field": "BRNAS1",
            "format": "text"
        },
        {
            "key": "cost",
            "label": "ราคาทุนทรัพย์สิน",
            "as400Field": "CSTAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "accum_deprec",
            "label": "ค่าเสื่อมราคาสะสม",
            "as400Field": "ACMAS1",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "net_book_value",
            "label": "มูลค่าสุทธิทางบัญชี",
            "as400Field": "NBVAS1",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm300c": {
    "code": "APM300C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบจัดซื้อ",
    "title": "บันทึกการเปลี่ยนใบแจ้งหนี้เป็นใบกำกับภาษี",
    "fullTitle": "บันทึกการเปลี่ยนใบแจ้งหนี้เป็นใบกำกับภาษี (APM300C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM300S",
    "sourceMember": "PURSRC_members\\APM300S.src",
    "description": "โปรแกรม บันทึกการเปลี่ยนใบแจ้งหนี้เป็นใบกำกับภาษี ตาม Blueprint AS/400 (APM300C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm330c": {
    "code": "APM330C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบจัดซื้อ",
    "title": "บันทึกแก้ไขรายละเอียดของใบกำกับภาษี",
    "fullTitle": "บันทึกแก้ไขรายละเอียดของใบกำกับภาษี (APM330C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM330S",
    "sourceMember": "PURSRC_members\\APM330S.src",
    "description": "โปรแกรม บันทึกแก้ไขรายละเอียดของใบกำกับภาษี ตาม Blueprint AS/400 (APM330C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apm320c": {
    "code": "APM320C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบจัดซื้อ",
    "title": "เลือกใบกำกับภาษีที่ต้องการทำการยื่น",
    "fullTitle": "เลือกใบกำกับภาษีที่ต้องการทำการยื่น (APM320C)",
    "type": "DSPF",
    "as400Table": "iszdta.APM320S",
    "sourceMember": "PURSRC_members\\APM320S.src",
    "description": "โปรแกรม เลือกใบกำกับภาษีที่ต้องการทำการยื่น ตาม Blueprint AS/400 (APM320C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "sys17_apr410c": {
    "code": "APR410C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบจัดซื้อ",
    "title": "รายงานแบบฟอร์มยื่นภาษีซื้อ",
    "fullTitle": "รายงานแบบฟอร์มยื่นภาษีซื้อ (APR410C)",
    "type": "PRTF",
    "as400Table": "iszdta.APR410S",
    "sourceMember": "PURSRC_members\\APR410S.src",
    "description": "โปรแกรม รายงานแบบฟอร์มยื่นภาษีซื้อ ตาม Blueprint AS/400 (APR410C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr420c": {
    "code": "APR420C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบจัดซื้อ",
    "title": "รายงานภาษีซื้อ",
    "fullTitle": "รายงานภาษีซื้อ (APR420C)",
    "type": "PRTF",
    "as400Table": "iszdta.APR420S",
    "sourceMember": "PURSRC_members\\APR420S.src",
    "description": "โปรแกรม รายงานภาษีซื้อ ตาม Blueprint AS/400 (APR420C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr300c": {
    "code": "APR300C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบจัดซื้อ",
    "title": "รายงานภาษีซื้อที่ยังไม่ถึงกำหนด",
    "fullTitle": "รายงานภาษีซื้อที่ยังไม่ถึงกำหนด (APR300C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKPV173",
    "sourceMember": "PURSRC_members\\APR300S.src",
    "description": "โปรแกรม รายงานภาษีซื้อที่ยังไม่ถึงกำหนด ตาม Blueprint AS/400 (APR300C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr450c": {
    "code": "APR450C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบจัดซื้อ",
    "title": "รายงานภาษีเงินได้หัก ณ.ที่จ่าย - ภ.ง.ด.3/ ภ.ง.ด.53/ ภ.ง.ด.1",
    "fullTitle": "รายงานภาษีเงินได้หัก ณ.ที่จ่าย - ภ.ง.ด.3/ ภ.ง.ด.53/ ภ.ง.ด.1 (APR450C)",
    "type": "PRTF",
    "as400Table": "iszdta.PV254",
    "sourceMember": "PURSRC_members\\APR450S.src",
    "description": "โปรแกรม รายงานภาษีเงินได้หัก ณ.ที่จ่าย - ภ.ง.ด.3/ ภ.ง.ด.53/ ภ.ง.ด.1 ตาม Blueprint AS/400 (APR450C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm310c": {
    "code": "ARM310C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบขาย",
    "title": "บันทึกแก้ไขรายละเอียดของใบกำกับภาษี",
    "fullTitle": "บันทึกแก้ไขรายละเอียดของใบกำกับภาษี (ARM310C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM310S",
    "sourceMember": "CUSSRC_members\\ARM310S.src",
    "description": "โปรแกรม บันทึกแก้ไขรายละเอียดของใบกำกับภาษี ตาม Blueprint AS/400 (ARM310C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm320c": {
    "code": "ARM320C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบขาย",
    "title": "เลือกใบกำกับภาษีที่ต้องการทำการยื่น",
    "fullTitle": "เลือกใบกำกับภาษีที่ต้องการทำการยื่น (ARM320C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM320S",
    "sourceMember": "CUSSRC_members\\ARM320S.src",
    "description": "โปรแกรม เลือกใบกำกับภาษีที่ต้องการทำการยื่น ตาม Blueprint AS/400 (ARM320C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr420c": {
    "code": "ARR420C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบขาย",
    "title": "รายงานภาษีขาย",
    "fullTitle": "รายงานภาษีขาย (ARR420C)",
    "type": "PRTF",
    "as400Table": "iszdta.ARR420S",
    "sourceMember": "CUSSRC_members\\ARR420S.src",
    "description": "โปรแกรม รายงานภาษีขาย ตาม Blueprint AS/400 (ARR420C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arm410c": {
    "code": "ARM410C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบขาย",
    "title": "แก้ไขหนังสือรับรองการหักภาษี ณ.ที่จ่าย",
    "fullTitle": "แก้ไขหนังสือรับรองการหักภาษี ณ.ที่จ่าย (ARM410C)",
    "type": "DSPF",
    "as400Table": "iszdta.ARM410S",
    "sourceMember": "CUSSRC_members\\ARM410S.src",
    "description": "โปรแกรม แก้ไขหนังสือรับรองการหักภาษี ณ.ที่จ่าย ตาม Blueprint AS/400 (ARM410C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "arr430c": {
    "code": "ARR430C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "ระบบขาย",
    "title": "รายงานหนังสือรับรองการหักภาษี ณ.ที่จ่าย",
    "fullTitle": "รายงานหนังสือรับรองการหักภาษี ณ.ที่จ่าย  (ARR430C)",
    "type": "PRTF",
    "as400Table": "iszdta.BIKPV255",
    "sourceMember": "CUSSRC_members\\ARR430S.src",
    "description": "โปรแกรม รายงานหนังสือรับรองการหักภาษี ณ.ที่จ่าย ตาม Blueprint AS/400 (ARR430C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "apr120c": {
    "code": "APR120C",
    "systemNumber": 17,
    "systemName": "ระบบภาษี",
    "systemKey": "tax",
    "category": "รายงานตรวจสอบประจำวัน",
    "title": "รายงาน ตรวจสอบภาษีมูลค่าเพิ่ม",
    "fullTitle": "รายงาน ตรวจสอบภาษีมูลค่าเพิ่ม (APR120C)",
    "type": "PRTF",
    "as400Table": "iszdta.APR120S",
    "sourceMember": "DAYSRC_members\\APR120S.src",
    "description": "โปรแกรม รายงาน ตรวจสอบภาษีมูลค่าเพิ่ม ตาม Blueprint AS/400 (APR120C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "tax_no",
            "label": "เลขที่ใบกำกับภาษี",
            "as400Field": "TAXNO",
            "format": "text"
        },
        {
            "key": "tax_date",
            "label": "วันที่ใบกำกับ",
            "as400Field": "TAXDTE",
            "format": "date"
        },
        {
            "key": "partner_code",
            "label": "รหัสผู้ค้า/ลูกค้า",
            "as400Field": "PTNNO",
            "format": "text"
        },
        {
            "key": "partner_name",
            "label": "ชื่อสถานประกอบการ",
            "format": "text"
        },
        {
            "key": "tax_id",
            "label": "เลขประจำตัวผู้เสียภาษี",
            "as400Field": "TAXID",
            "format": "text"
        },
        {
            "key": "tax_base",
            "label": "มูลค่าฐานภาษี",
            "as400Field": "TAXBAS",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "vat_amount",
            "label": "ภาษีมูลค่าเพิ่ม 7%",
            "as400Field": "VATAMT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "total_amount",
            "label": "ยอดเงินรวมทั้งสิ้น",
            "as400Field": "TOTAMT",
            "format": "amount",
            "align": "right"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "พิมพ์รายงาน (F1)",
            "action": "PRINT"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "autm01c": {
    "code": "AUTM01C",
    "systemNumber": 18,
    "systemName": "กำหนดสิทธิผู้ใช้โปรแกรม",
    "systemKey": "security",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกแฟ้มข้อมูลชุดรหัสโปรแกรมภายใต้ระบบงาน",
    "fullTitle": "บันทึกแฟ้มข้อมูลชุดรหัสโปรแกรมภายใต้ระบบงาน (AUTM01C)",
    "type": "DSPF",
    "as400Table": "iszdta.AUTM01S",
    "sourceMember": "AUTSRC_members\\AUTM01S.src",
    "description": "โปรแกรม บันทึกแฟ้มข้อมูลชุดรหัสโปรแกรมภายใต้ระบบงาน ตาม Blueprint AS/400 (AUTM01C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "user_id",
            "label": "รหัสผู้ใช้งาน",
            "as400Field": "USRAUT",
            "format": "text"
        },
        {
            "key": "user_name",
            "label": "ชื่อ-นามสกุล ผู้ใช้งาน",
            "as400Field": "NAMAUT",
            "format": "text"
        },
        {
            "key": "dept",
            "label": "แผนก/ฝ่าย",
            "as400Field": "DPTAUT",
            "format": "text"
        },
        {
            "key": "role",
            "label": "กลุ่มสิทธิ์ (Role/Level)",
            "as400Field": "LVLAUT",
            "format": "badge"
        },
        {
            "key": "approval_limit",
            "label": "วงเงินอนุมัติสูงสุด",
            "as400Field": "LIMAUT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_login",
            "label": "เข้าสู่ระบบล่าสุด",
            "as400Field": "LOGAUT",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "aut010c": {
    "code": "AUT010C",
    "systemNumber": 18,
    "systemName": "กำหนดสิทธิผู้ใช้โปรแกรม",
    "systemKey": "security",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกข้อมูลรหัสผู้ใช้งาน",
    "fullTitle": "บันทึกข้อมูลรหัสผู้ใช้งาน (AUT010C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": "AUTSRC_members\\AUT010S.src",
    "description": "โปรแกรม บันทึกข้อมูลรหัสผู้ใช้งาน ตาม Blueprint AS/400 (AUT010C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "user_id",
            "label": "รหัสผู้ใช้งาน",
            "as400Field": "USRAUT",
            "format": "text"
        },
        {
            "key": "user_name",
            "label": "ชื่อ-นามสกุล ผู้ใช้งาน",
            "as400Field": "NAMAUT",
            "format": "text"
        },
        {
            "key": "dept",
            "label": "แผนก/ฝ่าย",
            "as400Field": "DPTAUT",
            "format": "text"
        },
        {
            "key": "role",
            "label": "กลุ่มสิทธิ์ (Role/Level)",
            "as400Field": "LVLAUT",
            "format": "badge"
        },
        {
            "key": "approval_limit",
            "label": "วงเงินอนุมัติสูงสุด",
            "as400Field": "LIMAUT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_login",
            "label": "เข้าสู่ระบบล่าสุด",
            "as400Field": "LOGAUT",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "aut020c": {
    "code": "AUT020C",
    "systemNumber": 18,
    "systemName": "กำหนดสิทธิผู้ใช้โปรแกรม",
    "systemKey": "security",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกสิทธิการใช้ระบบงาน ภายใต้รหัสผู้ใช้",
    "fullTitle": "บันทึกสิทธิการใช้ระบบงาน ภายใต้รหัสผู้ใช้ (AUT020C)",
    "type": "DSPF",
    "as400Table": "iszdta.AUT020S",
    "sourceMember": "AUTSRC_members\\AUT020S.src",
    "description": "โปรแกรม บันทึกสิทธิการใช้ระบบงาน ภายใต้รหัสผู้ใช้ ตาม Blueprint AS/400 (AUT020C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "user_id",
            "label": "รหัสผู้ใช้งาน",
            "as400Field": "USRAUT",
            "format": "text"
        },
        {
            "key": "user_name",
            "label": "ชื่อ-นามสกุล ผู้ใช้งาน",
            "as400Field": "NAMAUT",
            "format": "text"
        },
        {
            "key": "dept",
            "label": "แผนก/ฝ่าย",
            "as400Field": "DPTAUT",
            "format": "text"
        },
        {
            "key": "role",
            "label": "กลุ่มสิทธิ์ (Role/Level)",
            "as400Field": "LVLAUT",
            "format": "badge"
        },
        {
            "key": "approval_limit",
            "label": "วงเงินอนุมัติสูงสุด",
            "as400Field": "LIMAUT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_login",
            "label": "เข้าสู่ระบบล่าสุด",
            "as400Field": "LOGAUT",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "aut030c": {
    "code": "AUT030C",
    "systemNumber": 18,
    "systemName": "กำหนดสิทธิผู้ใช้โปรแกรม",
    "systemKey": "security",
    "category": "บันทึกข้อมูล",
    "title": "ลบข้อมูลรหัสผู้ใช้งาน",
    "fullTitle": "ลบข้อมูลรหัสผู้ใช้งาน  (AUT030C)",
    "type": "DSPF",
    "as400Table": "iszdta.AUT030S",
    "sourceMember": "AUTSRC_members\\AUT030S.src",
    "description": "โปรแกรม ลบข้อมูลรหัสผู้ใช้งาน ตาม Blueprint AS/400 (AUT030C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "user_id",
            "label": "รหัสผู้ใช้งาน",
            "as400Field": "USRAUT",
            "format": "text"
        },
        {
            "key": "user_name",
            "label": "ชื่อ-นามสกุล ผู้ใช้งาน",
            "as400Field": "NAMAUT",
            "format": "text"
        },
        {
            "key": "dept",
            "label": "แผนก/ฝ่าย",
            "as400Field": "DPTAUT",
            "format": "text"
        },
        {
            "key": "role",
            "label": "กลุ่มสิทธิ์ (Role/Level)",
            "as400Field": "LVLAUT",
            "format": "badge"
        },
        {
            "key": "approval_limit",
            "label": "วงเงินอนุมัติสูงสุด",
            "as400Field": "LIMAUT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_login",
            "label": "เข้าสู่ระบบล่าสุด",
            "as400Field": "LOGAUT",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "aut040c": {
    "code": "AUT040C",
    "systemNumber": 18,
    "systemName": "กำหนดสิทธิผู้ใช้โปรแกรม",
    "systemKey": "security",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกเปลี่ยนแปลง Password  ของรหัสผู้ใช้งาน",
    "fullTitle": "บันทึกเปลี่ยนแปลง Password  ของรหัสผู้ใช้งาน  (AUT040C)",
    "type": "DSPF",
    "as400Table": "iszdta.BIKDATA",
    "sourceMember": "AUTSRC_members\\AUT040S.src",
    "description": "โปรแกรม บันทึกเปลี่ยนแปลง Password  ของรหัสผู้ใช้งาน ตาม Blueprint AS/400 (AUT040C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "user_id",
            "label": "รหัสผู้ใช้งาน",
            "as400Field": "USRAUT",
            "format": "text"
        },
        {
            "key": "user_name",
            "label": "ชื่อ-นามสกุล ผู้ใช้งาน",
            "as400Field": "NAMAUT",
            "format": "text"
        },
        {
            "key": "dept",
            "label": "แผนก/ฝ่าย",
            "as400Field": "DPTAUT",
            "format": "text"
        },
        {
            "key": "role",
            "label": "กลุ่มสิทธิ์ (Role/Level)",
            "as400Field": "LVLAUT",
            "format": "badge"
        },
        {
            "key": "approval_limit",
            "label": "วงเงินอนุมัติสูงสุด",
            "as400Field": "LIMAUT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_login",
            "label": "เข้าสู่ระบบล่าสุด",
            "as400Field": "LOGAUT",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "aut050c": {
    "code": "AUT050C",
    "systemNumber": 18,
    "systemName": "กำหนดสิทธิผู้ใช้โปรแกรม",
    "systemKey": "security",
    "category": "บันทึกข้อมูล",
    "title": "บันทึกสิทธิวงเงินการอนุมัติจ่าย ในระบบจ่ายเงิน",
    "fullTitle": "บันทึกสิทธิวงเงินการอนุมัติจ่าย ในระบบจ่ายเงิน (AUT050C)",
    "type": "DSPF",
    "as400Table": "iszdta.AUT050S",
    "sourceMember": "AUTSRC_members\\AUT050S.src",
    "description": "โปรแกรม บันทึกสิทธิวงเงินการอนุมัติจ่าย ในระบบจ่ายเงิน ตาม Blueprint AS/400 (AUT050C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "user_id",
            "label": "รหัสผู้ใช้งาน",
            "as400Field": "USRAUT",
            "format": "text"
        },
        {
            "key": "user_name",
            "label": "ชื่อ-นามสกุล ผู้ใช้งาน",
            "as400Field": "NAMAUT",
            "format": "text"
        },
        {
            "key": "dept",
            "label": "แผนก/ฝ่าย",
            "as400Field": "DPTAUT",
            "format": "text"
        },
        {
            "key": "role",
            "label": "กลุ่มสิทธิ์ (Role/Level)",
            "as400Field": "LVLAUT",
            "format": "badge"
        },
        {
            "key": "approval_limit",
            "label": "วงเงินอนุมัติสูงสุด",
            "as400Field": "LIMAUT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_login",
            "label": "เข้าสู่ระบบล่าสุด",
            "as400Field": "LOGAUT",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
  "aut060c": {
    "code": "AUT060C",
    "systemNumber": 18,
    "systemName": "กำหนดสิทธิผู้ใช้โปรแกรม",
    "systemKey": "security",
    "category": "บันทึกข้อมูล",
    "title": "คัดลอกสิทธิการใช้ระบบงานของรหัสผู้ใช้ ให้แก่รหัสผู้ใช้คนอื่น",
    "fullTitle": "คัดลอกสิทธิการใช้ระบบงานของรหัสผู้ใช้ ให้แก่รหัสผู้ใช้คนอื่น (AUT060C)",
    "type": "DSPF",
    "as400Table": "iszdta.AUT060S",
    "sourceMember": "AUTSRC_members\\AUT060S.src",
    "description": "โปรแกรม คัดลอกสิทธิการใช้ระบบงานของรหัสผู้ใช้ ให้แก่รหัสผู้ใช้คนอื่น ตาม Blueprint AS/400 (AUT060C)",
    "columns": [
        {
            "key": "status",
            "label": "สถานะ",
            "format": "status",
            "align": "center",
            "width": "w-16"
        },
        {
            "key": "user_id",
            "label": "รหัสผู้ใช้งาน",
            "as400Field": "USRAUT",
            "format": "text"
        },
        {
            "key": "user_name",
            "label": "ชื่อ-นามสกุล ผู้ใช้งาน",
            "as400Field": "NAMAUT",
            "format": "text"
        },
        {
            "key": "dept",
            "label": "แผนก/ฝ่าย",
            "as400Field": "DPTAUT",
            "format": "text"
        },
        {
            "key": "role",
            "label": "กลุ่มสิทธิ์ (Role/Level)",
            "as400Field": "LVLAUT",
            "format": "badge"
        },
        {
            "key": "approval_limit",
            "label": "วงเงินอนุมัติสูงสุด",
            "as400Field": "LIMAUT",
            "format": "amount",
            "align": "right"
        },
        {
            "key": "last_login",
            "label": "เข้าสู่ระบบล่าสุด",
            "as400Field": "LOGAUT",
            "format": "date"
        }
    ],
    "functionKeys": [
        {
            "key": "F1",
            "label": "เพิ่มรายการ (F1)",
            "action": "ADD"
        },
        {
            "key": "F5",
            "label": "แก้ไข/รีเฟรช (F5)",
            "action": "EDIT"
        },
        {
            "key": "F3",
            "label": "ออก (F3)",
            "action": "EXIT",
            "variant": "outline"
        },
        {
            "key": "F12",
            "label": "ยกเลิก (F12)",
            "action": "CANCEL",
            "variant": "outline"
        }
    ]
},
};

export function getProgramSpec(slugOrCode: string): ProgramSpec | null {
  const clean = slugOrCode.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (AS400_PROGRAM_SPECS[clean]) return AS400_PROGRAM_SPECS[clean];

  const withC = clean.endsWith("c") ? clean : clean + "c";
  const withoutC = clean.replace(/c$/, "");
  if (AS400_PROGRAM_SPECS[withC]) return AS400_PROGRAM_SPECS[withC];
  if (AS400_PROGRAM_SPECS[withoutC]) return AS400_PROGRAM_SPECS[withoutC];

  const cleanNoC = clean.replace(/c$/, "");
  for (const [k, spec] of Object.entries(AS400_PROGRAM_SPECS)) {
    const kNoC = k.replace(/c$/, "");
    const specCodeNoC = spec.code.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/c$/, "");
    if (k === clean || kNoC === cleanNoC || specCodeNoC === cleanNoC) {
      return spec;
    }
  }
  return null;
}

