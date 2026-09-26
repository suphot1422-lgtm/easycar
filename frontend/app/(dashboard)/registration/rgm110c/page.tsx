"use client"

import { useState } from "react"
import { RegistrationReportView, RegistrationReportColumn } from "../components/RegistrationReportView"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "ลำดับ", key: "record_no", width: "70px", align: "center" },
  { header: "รหัสค่าใช้จ่าย", key: "code_no", width: "100px", align: "center" },
  { header: "รหัสสินค้า/รุ่น", key: "product_code", width: "120px", align: "center" },
  { header: "ชื่อรายการค่าธรรมเนียม", key: "thai_name" },
  { header: "ค่าจดทะเบียน (ต้นทุน)", key: "expense_reg", width: "140px", align: "right", format: "currency" },
  { header: "ค่าบริการ/รายได้", key: "income_reg", width: "140px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "120px", align: "center", format: "badge" },
]

export default function RGM110CPage() {
  const [openModal, setOpenModal] = useState(false)
  const [codeNo, setCodeNo] = useState("")
  const [productCode, setProductCode] = useState("")
  const [thaiName, setThaiName] = useState("")
  const [expenseReg, setExpenseReg] = useState<number>(0)
  const [incomeReg, setIncomeReg] = useState<number>(0)
  const [status, setStatus] = useState("A")
  const [submitting, setSubmitting] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleSave = async () => {
    if (!codeNo.trim() || !thaiName.trim()) {
      alert("กรุณากรอกรหัสและชื่อรายการ")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/registration/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code_no: codeNo.trim(),
          product_code: productCode.trim(),
          thai_name: thaiName.trim(),
          expense_reg: expenseReg,
          income_reg: incomeReg,
          status,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกสำเร็จ")
        setOpenModal(false)
        setRefreshKey((k) => k + 1)
      } else {
        alert("เกิดข้อผิดพลาดในการบันทึก")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อ")
    } finally {
      setSubmitting(false)
    }
  }

  const handleOpenEdit = (item: any) => {
    setCodeNo(item.code_no)
    setProductCode(item.product_code)
    setThaiName(item.thai_name)
    setExpenseReg(item.expense_reg)
    setIncomeReg(item.income_reg)
    setStatus(item.raw_status || "A")
    setOpenModal(true)
  }

  return (
    <>
      <RegistrationReportView
        key={refreshKey}
        programCode="RGM110C"
        programTitle="ปรับปรุงรหัสเริ่มต้นของระบบทะเบียน"
        as400Source="ISZLIB/REGSRC/RGM110"
        endpoint="/api/v1/registration/rates"
        columns={COLUMNS}
        sortKey="code_no"
        actionButtonLabel="เพิ่มรหัสใหม่ (F6)"
        onActionClick={() => {
          setCodeNo("")
          setProductCode("")
          setThaiName("")
          setExpenseReg(0)
          setIncomeReg(0)
          setStatus("A")
          setOpenModal(true)
        }}
        onRowClick={handleOpenEdit}
      />

      {/* Edit Modal */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">RGM110</span>
              ปรับปรุงรหัสเริ่มต้นระบบงานทะเบียน
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 text-xs py-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px] text-muted-foreground">รหัสค่าใช้จ่าย</Label>
                <Input
                  value={codeNo}
                  onChange={(e) => setCodeNo(e.target.value)}
                  placeholder="เช่น RG01"
                  maxLength={5}
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">รหัสสินค้า / รุ่นรถ</Label>
                <Input
                  value={productCode}
                  onChange={(e) => setProductCode(e.target.value)}
                  placeholder="เช่น FKH905"
                  maxLength={20}
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
            </div>

            <div>
              <Label className="text-[11px] text-muted-foreground">ชื่อรายการค่าธรรมเนียม</Label>
              <Input
                value={thaiName}
                onChange={(e) => setThaiName(e.target.value)}
                placeholder="ระบุชื่อภาษาไทย"
                maxLength={40}
                className="h-7 text-xs mt-1"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px] text-muted-foreground">ค่าจดทะเบียน (ต้นทุน)</Label>
                <Input
                  type="number"
                  value={expenseReg}
                  onChange={(e) => setExpenseReg(parseFloat(e.target.value) || 0)}
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">ค่าบริการ/รายได้จดทะเบียน</Label>
                <Input
                  type="number"
                  value={incomeReg}
                  onChange={(e) => setIncomeReg(parseFloat(e.target.value) || 0)}
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>
            </div>

            <div>
              <Label className="text-[11px] text-muted-foreground">สถานะ</Label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-7 w-full px-2 text-xs rounded border border-input bg-background mt-1"
              >
                <option value="A">ใช้งาน (Active)</option>
                <option value="I">ยกเลิก (Inactive)</option>
              </select>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setOpenModal(false)}>
              ยกเลิก
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white"
              onClick={handleSave}
              disabled={submitting}
            >
              {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
