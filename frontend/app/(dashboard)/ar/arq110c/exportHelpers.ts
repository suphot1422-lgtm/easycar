import {
  Arq110AgingData,
  Arq110ChequeRow,
  Arq110CoOutstandingRow,
  Arq110CoStatementRow,
  Arq110CustomerRow,
  Arq110FixInfoData,
  Arq110OutstandingRow,
  Arq110StatementRow,
  Arq110SummaryData,
  Arq110Tab,
  fmtInt,
  fmtMoney,
} from "./types"

export interface TabularExport {
  headers: string[]
  rows: string[][]
  footerText: string
}

export function buildArq110ExportData(params: {
  activeTab: Arq110Tab | null
  customers: Arq110CustomerRow[]
  coOutstanding: Arq110CoOutstandingRow[]
  coStatement: Arq110CoStatementRow[]
  fixInfo: Arq110FixInfoData | null
  outstanding: Arq110OutstandingRow[]
  statement: Arq110StatementRow[]
  summary: Arq110SummaryData | null
  aging: Arq110AgingData | null
  cheques: Arq110ChequeRow[]
  summaryMeta: Record<string, number>
}): TabularExport {
  const { activeTab } = params
  if (!activeTab) return { headers: [], rows: [], footerText: "" }

  if (activeTab === "F1") {
    return {
      headers: ["ลำดับ", "สถานะ", "รหัสลูกหนี้", "ชื่อลูกหนี้", "ประเภท", "ผู้ดูแล/ติดต่อ", "เอกสาร", "ยอดค้างชำระ"],
      rows: params.customers.map((r, i) => [
        String(i + 1),
        r.status === "I" ? "ยกเลิก" : "ปกติ",
        r.customer_code_fmt,
        r.customer_name,
        r.customer_type_name,
        r.contact_person || r.detailer_name || "-",
        fmtInt(r.doc_count),
        fmtMoney(r.open_balance),
      ]),
      footerText: `รวมทั้งหมด ${fmtInt(params.customers.length)} รายชื่อ · ยอดค้างชำระรวม ${fmtMoney(params.summaryMeta.total_open_balance)} บาท`,
    }
  }

  if (activeTab === "F2") {
    return {
      headers: ["ลำดับ", "สถานะ", "บัญชี", "เลขที่ใบสั่งขาย", "วันที่", "รหัสลูกหนี้", "ชื่อลูกหนี้", "เลขตัวถัง/แบบรถ", "สินค้า", "สั่งซื้อ", "ค้างส่ง", "มูลค่า"],
      rows: params.coOutstanding.map((r, i) => [
        String(i + 1),
        r.status === "I" ? "ยกเลิก" : "ปกติ",
        r.acct_type,
        r.order_no,
        r.order_date,
        r.customer_code_fmt,
        r.customer_name,
        r.frame_no ? `${r.frame_no}${r.style_desc ? ` (${r.style_desc})` : ""}` : "-",
        `${r.product_code} ${r.product_name}`.trim(),
        `${fmtInt(r.qty_1)}/${fmtInt(r.qty_2)}`,
        `${fmtInt(r.bal_1)}/${fmtInt(r.bal_2)}`,
        fmtMoney(r.amount),
      ]),
      footerText: `รวม ${fmtInt(params.coOutstanding.length)} รายการ · มูลค่ารวม ${fmtMoney(params.summaryMeta.total_amount)} บาท`,
    }
  }

  if (activeTab === "F3" || activeTab === "F4") {
    return {
      headers: ["ลำดับ", "สถานะ", "บัญชี", "ประเภท", "เลขที่เอกสาร", "วันที่", "ลูกหนี้", "เลขตัวถัง/แบบรถ", "สินค้า", "จำนวน", "คงเหลือ"],
      rows: params.coStatement.map((r, i) => [
        String(i + 1),
        r.row_type === "DELIVERY" ? "ส่งแล้ว" : r.status === "I" ? "ยกเลิก" : "ปกติ",
        r.acct_type,
        r.doc_code_label,
        r.doc_no,
        r.doc_date,
        `${r.customer_code_fmt} ${r.customer_name}`,
        r.frame_no ? `${r.frame_no}${r.style_desc ? ` (${r.style_desc})` : ""}` : "-",
        `${r.product_code} ${r.product_name}`.trim(),
        `${fmtInt(r.qty_1)}/${fmtInt(r.qty_2)}`,
        `${fmtInt(r.bal_1)}/${fmtInt(r.bal_2)}`,
      ]),
      footerText: `รวม ${fmtInt(params.coStatement.length)} แถว · สั่งซื้อ ${fmtInt(params.summaryMeta.total_order_1)} · ส่งแล้ว ${fmtInt(params.summaryMeta.total_ship_1)} · คงเหลือ ${fmtInt(params.summaryMeta.total_balance_1)}`,
    }
  }

  if (activeTab === "F5" && params.fixInfo?.customer) {
    const c = params.fixInfo.customer
    return {
      headers: ["รายการข้อมูล", "รายละเอียด"],
      rows: [
        ["รหัสลูกหนี้", c.customer_code_fmt],
        ["ชื่อลูกหนี้ (ภาษาไทย)", c.customer_name],
        ["ชื่อลูกหนี้ (ภาษาอังกฤษ)", c.eng_name || "-"],
        ["ที่อยู่ 1", c.address1 || "-"],
        ["ที่อยู่ 2", c.address2 || "-"],
        ["ภาค / เขต / ตำบล / อำเภอ", `${c.region_name || c.region_code || "-"} / ${c.area_name || c.area_code || "-"} / ${c.sub_area_name || c.sub_area_code || "-"} / ${c.amphur_name || c.amphur_code || "-"}`],
        ["ประเภทลูกหนี้", c.customer_type_name || c.customer_type || "-"],
        ["ผู้ดูแล / ตัวแทน", c.detailer_name || c.detailer_code || "-"],
        ["ผู้ติดต่อ / โทรศัพท์", c.contact_person || "-"],
        ["เลขประจำตัวผู้เสียภาษี", `${c.tax_id || "-"} (สาขา ${c.branch_code_tax || "-"})`],
        ["วันที่เริ่มติดต่อ", c.start_date || "-"],
      ],
      footerText: `สถานะบัญชี: ${c.status === "I" ? "ยกเลิก" : "ปกติ"}`,
    }
  }

  if (activeTab === "F6") {
    return {
      headers: ["ลำดับ", "สถานะ", "บัญชี", "ประเภท", "เลขที่เอกสาร", "วันที่เอกสาร", "ครบกำหนด", "เช็ค", "รหัสลูกหนี้", "ชื่อลูกหนี้", "มูลค่าเอกสาร", "ยอดคงเหลือ"],
      rows: params.outstanding.map((r, i) => [
        String(i + 1),
        r.status === "I" ? "ยกเลิก" : "ปกติ",
        r.acct_type,
        r.doc_code_abb || r.doc_code,
        r.doc_no,
        r.doc_date,
        r.due_date || "-",
        r.cheque_no || "-",
        r.customer_code_fmt,
        r.customer_name,
        fmtMoney(r.doc_amount),
        fmtMoney(r.balance_amount),
      ]),
      footerText: `รวม ${fmtInt(params.outstanding.length)} รายการ · มูลค่า ${fmtMoney(params.summaryMeta.total_amount)} · ค้างชำระ ${fmtMoney(params.summaryMeta.total_balance)} บาท`,
    }
  }

  if (activeTab === "F7") {
    return {
      headers: ["ลำดับ", "สถานะ", "บัญชี", "ประเภท", "เลขที่เอกสาร", "วันที่", "เช็ค", "ครบกำหนด", "ลูกหนี้", "จำนวนเงิน", "ยอดคงเหลือ"],
      rows: params.statement.map((r, i) => [
        String(i + 1),
        r.row_type === "SETTLEMENT" ? "ตัดชำระ" : r.status === "I" ? "ยกเลิก" : "ตั้งหนี้",
        r.acct_type || "-",
        r.doc_code_abb || r.doc_code,
        r.doc_no,
        r.doc_date,
        r.cheque_no || "-",
        r.due_date || "-",
        `${r.customer_code_fmt} ${r.customer_name}`,
        fmtMoney(r.amount),
        r.balance_amount !== null ? fmtMoney(r.balance_amount) : "",
      ]),
      footerText: `ตั้งหนี้รวม ${fmtMoney(params.summaryMeta.total_debit)} · ตัดชำระรวม ${fmtMoney(params.summaryMeta.total_credit)} · คงเหลือสุทธิ ${fmtMoney(params.summaryMeta.ending_balance)} บาท`,
    }
  }

  if (activeTab === "F8" && params.summary) {
    const s = params.summary
    return {
      headers: ["รายการสรุปยอดบัญชีลูกหนี้", "จำนวนเงิน (บาท)"],
      rows: [
        ["ยอดยกมาต้นงวด", fmtMoney(s.balance_forward)],
        ["ยอดขายเชื่อประจำเดือน", fmtMoney(s.mtd_sales_invoice)],
        ["ยอดรับชำระประจำเดือน", fmtMoney(s.mtd_receipt)],
        ["ใบเพิ่มหนี้ประจำเดือน", fmtMoney(s.mtd_debit_note)],
        ["ใบลดหนี้ประจำเดือน", fmtMoney(s.mtd_credit_note)],
        ["ปรับปรุงบัญชีประจำเดือน", fmtMoney(s.mtd_adjustment)],
        ["ยอดคงเหลือสุทธิตามงวด", fmtMoney(s.ending_balance)],
        ["เช็คล่วงหน้า / รอเรียกเก็บ / เช็คคืน", `${fmtMoney(s.post_date_cheque_bal)} / ${fmtMoney(s.unclear_cheque_bal)} / ${fmtMoney(s.cheque_return_bal)}`],
        ["ยอดใบกำกับค้างชำระ (ปัจจุบัน)", fmtMoney(s.live_invoice_balance)],
        ["ยอดเช็คคงค้าง (ปัจจุบัน)", fmtMoney(s.live_cheque_balance)],
        ["ยอดขายสะสมประจำปี", fmtMoney(s.ytd_sales_order)],
        ["ยอดรับชำระสะสมประจำปี", fmtMoney(s.ytd_receipt)],
      ],
      footerText: `ลูกหนี้: ${s.customer_code_fmt} — ${s.customer_name}`,
    }
  }

  if (activeTab === "F9" && params.aging) {
    const a = params.aging
    const rows: string[][] = []
    a.buckets.forEach((b, idx) => {
      rows.push(["ใบกำกับภาษี", b, fmtMoney(a.sales_invoice.not_yet_due[idx]), fmtMoney(a.sales_invoice.over_due[idx])])
    })
    rows.push(["ใบกำกับภาษี", "รวมใบกำกับภาษี", fmtMoney(a.sales_invoice.not_yet_due_total), fmtMoney(a.sales_invoice.over_due_total)])
    a.buckets.forEach((b, idx) => {
      rows.push(["เช็ครับ", b, fmtMoney(a.cheque.not_yet_due[idx]), fmtMoney(a.cheque.over_due[idx])])
    })
    rows.push(["เช็ครับ", "รวมเช็ครับ", fmtMoney(a.cheque.not_yet_due_total), fmtMoney(a.cheque.over_due_total)])
    return {
      headers: ["ประเภท", "ช่วงอายุหนี้", "ยังไม่ถึงกำหนด", "เกินกำหนดชำระ"],
      rows,
      footerText: `รวมทั้งสิ้น: ยังไม่ถึงกำหนด ${fmtMoney(a.grand_not_yet_due)} · เกินกำหนด ${fmtMoney(a.grand_over_due)} · สุทธิ ${fmtMoney(a.grand_total)} บาท`,
    }
  }

  return {
    headers: ["ลำดับ", "สถานะเช็ค", "ครบกำหนดเช็ค", "ธนาคาร", "เลขที่เช็ค", "เอกสารอ้างอิง", "วันที่เอกสาร", "บัญชี", "ลูกหนี้", "จำนวนเงิน", "ยอดคงเหลือ"],
    rows: params.cheques.map((r, i) => [
      String(i + 1),
      r.cheque_status_label,
      r.cheque_due_date || "-",
      r.bank_code ? `${r.bank_code} ${r.bank_name}`.trim() : "-",
      r.cheque_no || "-",
      `${r.doc_code_abb || r.doc_code} ${r.doc_no}`,
      r.doc_date,
      r.acct_type,
      `${r.customer_code_fmt} ${r.customer_name}`,
      fmtMoney(r.amount),
      fmtMoney(r.balance_amount),
    ]),
    footerText: `รวม ${fmtInt(params.cheques.length)} ฉบับ · มูลค่า ${fmtMoney(params.summaryMeta.total_amount)} · คงเหลือ ${fmtMoney(params.summaryMeta.total_balance)} บาท`,
  }
}

export function downloadCsv(filename: string, data: TabularExport) {
  const esc = (s: string) => `"${String(s ?? "").replace(/"/g, '""')}"`
  const lines = [data.headers.map(esc).join(","), ...data.rows.map((r) => r.map(esc).join(","))]
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
