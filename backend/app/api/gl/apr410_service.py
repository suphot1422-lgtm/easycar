"""
APR410 Voucher Form Print Service (พิมพ์แบบฟอร์มใบสำคัญ)
Queries `iszdta."GSKGMM"` (or `"GMMX19"` for year < 20) and cascades partner/tax/cheque/PO/frame
lookups across BIKPV1, BIKSV1, BIKRT1, BIKRT2, BIKAS2, BIKAM5, BIKVM1, BIKVM3, BIKCM1, BIKAM3,
BIKMAS, BIKPT1, BIKST3, BIKSTY, and BIKCDE.
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    list_companies,
    lookup_years,
    make_compact_account_code,
    make_full_account_code,
    normalize_prefix,
    normalize_year2,
    yymmdd_to_ddmmyy,
)
from app.api.gl.glm210_service import (
    format_doc_no,
    list_branches_for_company,
    list_doc_codes,
    load_doc_name_map,
)

APR411_DOC_CODES = {
    "401", "406", "409", "410", "411", "414",
    "416", "417", "421", "428", "902", "991",
}


def resolve_template_type(doc_code: str) -> str:
    dcd = (doc_code or "").strip().upper()
    if dcd.startswith("A") or dcd.startswith("T"):
        return "APR412P"
    if dcd.startswith("R") or dcd in APR411_DOC_CODES:
        return "APR411P"
    return "APR410P"


def resolve_voucher_prefix(company_code: str, branch_code: str) -> str:
    cmp = (company_code or "").strip()
    brn = (branch_code or "").strip()
    if cmp == "77":
        if brn == "00":
            return "BPRY-"
        if brn == "01":
            return "BPPD-"
        return f"BP{brn}-"
    if brn == "00":
        return "RY-"
    if brn == "01":
        return "PD-"
    if brn == "02":
        return "BP-"
    return f"{brn}-" if brn else ""


def _load_bikcde_map(db: Session, cid: str) -> Dict[str, str]:
    rows = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("CNOCDE", '')) AS cno,
                   TRIM(COALESCE("TNMCDE", '')) AS tnm,
                   TRIM(COALESCE("ENMCDE", '')) AS enm
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
            """
        ),
        {"cid": cid},
    ).mappings().fetchall()
    return {r["cno"]: (r["tnm"] or r["enm"] or r["cno"]) for r in rows if r["cno"]}


def _clean_tax_id(raw: Optional[str]) -> str:
    s = (raw or "").strip()
    if not s or set(s) == {"0"} or s == "00000000":
        return ""
    return s


def _lookup_vendor(
    db: Session,
    vno: str,
    cq_map: Dict[str, str],
) -> Tuple[str, str, str]:
    """Return (partner_code, partner_name, partner_tax_id) from BIKVM1 + BIKVM3."""
    code = (vno or "").strip()[:5]
    if not code:
        return ("", "", "")
    vm1 = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("TNMVM1", '')) AS tnm,
                   TRIM(COALESCE("ENMVM1", '')) AS enm,
                   COALESCE("SDTVM1", 0) AS sdt
            FROM iszdta."BIKVM1"
            WHERE TRIM(COALESCE("VNOVM1", '')) = :vno
            LIMIT 1
            """
        ),
        {"vno": code},
    ).mappings().fetchone()
    if not vm1:
        return (code, "", "")
    name = vm1["tnm"] or vm1["enm"] or ""
    sdt = int(vm1["sdt"] or 0)
    if sdt > 0:
        loc = f"สาขาที่ {str(sdt).zfill(5)}"
    else:
        loc = cq_map.get("00", "")
    full_name = f"{name} {loc}".strip() if (name and loc) else name

    vm3 = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("TAXVM3", '')) AS tax
            FROM iszdta."BIKVM3"
            WHERE TRIM(COALESCE("VNOVM3", '')) = :vno
            LIMIT 1
            """
        ),
        {"vno": code},
    ).mappings().fetchone()
    tax_id = _clean_tax_id(vm3["tax"]) if vm3 else ""
    return (code, full_name, tax_id)


def _lookup_customer_or_employee(
    db: Session,
    cno: str,
    branch_code: str,
    cq_map: Dict[str, str],
    pe_map: Dict[str, str],
) -> Tuple[str, str, str]:
    """Return (partner_code, partner_name, partner_tax_id) from BIKMAS (1*) or BIKCM1+BIKAM3 (2*)."""
    code = (cno or "").strip()
    if not code:
        return ("", "", "")

    if code.startswith("1") and len(code) >= 2:
        ety = code[0]
        epn_str = code[1:].strip()
        if epn_str.isdigit():
            mas = db.execute(
                text(
                    """
                    SELECT TRIM(COALESCE("PREMAS", '')) AS pre,
                           TRIM(COALESCE("FNMMAS", '')) AS fnm,
                           TRIM(COALESCE("LNMMAS", '')) AS lnm
                    FROM iszdta."BIKMAS"
                    WHERE TRIM(COALESCE("ETYMAS", '')) = :ety
                      AND "EPNMAS" = :epn
                    ORDER BY CASE WHEN TRIM(COALESCE("DIVMAS", '')) = :brn THEN 0 ELSE 1 END
                    LIMIT 1
                    """
                ),
                {"ety": ety, "epn": int(epn_str), "brn": branch_code},
            ).mappings().fetchone()
            if mas:
                pre_txt = pe_map.get(mas["pre"], "")
                parts = [p for p in (pre_txt, mas["fnm"], mas["lnm"]) if p]
                return (code, " ".join(parts).strip(), "")
        return (code, "", "")

    cm1 = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("TNMCM1", '')) AS tnm,
                   TRIM(COALESCE("ENMCM1", '')) AS enm
            FROM iszdta."BIKCM1"
            WHERE TRIM(COALESCE("CNOCM1", '')) = :cno
            LIMIT 1
            """
        ),
        {"cno": code},
    ).mappings().fetchone()
    if not cm1:
        return (code, "", "")
    name = cm1["tnm"] or cm1["enm"] or ""
    tax_id = ""
    am3 = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("AMPAM3", '')) AS amp,
                   COALESCE("BFIAM3", 0) AS bfi,
                   TRIM(COALESCE("DTLAM3", '')) AS dtl,
                   COALESCE("CRLAM3", 0) AS crl
            FROM iszdta."BIKAM3"
            WHERE TRIM(COALESCE("CNOAM3", '')) = :cno
              AND TRIM(COALESCE("ACCAM3", '')) = '0000'
            LIMIT 1
            """
        ),
        {"cno": code},
    ).mappings().fetchone()
    if am3:
        amp = am3["amp"] or ""
        if amp:
            bfi_int = int(am3["bfi"] or 0)
            loc = f"สาขาที่ {str(bfi_int).zfill(5)}" if bfi_int > 0 else cq_map.get(amp, "")
            if loc:
                name = f"{name} {loc}".strip()
        dtl = (am3["dtl"] or "").strip()
        crl = int(am3["crl"] or 0)
        raw_tax = f"{dtl}{str(crl).zfill(6) if crl > 0 else ''}".strip()
        tax_id = _clean_tax_id(raw_tax)
    return (code, name, tax_id)


def _lookup_chassis_model(db: Session, serial_no: Optional[str]) -> str:
    ser = (serial_no or "").strip()
    if not ser:
        return ""
    row = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("TATSTY", '')) AS tat,
                   TRIM(COALESCE("EATSTY", '')) AS eat
            FROM iszdta."BIKSTY"
            WHERE TRIM(COALESCE("SERSTY", '')) = :ser
            LIMIT 1
            """
        ),
        {"ser": ser},
    ).mappings().fetchone()
    model = (row["tat"] or row["eat"] or "") if row else ""
    return f"{ser} / {model}".strip(" /") if model else ser


def _lookup_po_or_st3_ref(
    db: Session,
    year2: int,
    cmp: str,
    brn: str,
    rcd: str,
    rno: str,
    vno: str = "",
) -> str:
    """Supplemental PO / Delivery ref lookup from BIKPT1 or BIKST3."""
    if rcd in ("702", "112", "111") and rno:
        st3 = db.execute(
            text(
                """
                SELECT "DNOST3" AS dno, TRIM(COALESCE("SERST3", '')) AS ser
                FROM iszdta."BIKST3"
                WHERE "YARST3" = :yr AND TRIM(COALESCE("CMPST3", '')) = :cmp
                  AND TRIM(COALESCE("BRNST3", '')) = :brn
                  AND TRIM(COALESCE("RCDST3", '')) = :rcd
                  AND TRIM(COALESCE("RFNST3", '')) = :rno
                LIMIT 1
                """
            ),
            {"yr": year2, "cmp": cmp, "brn": brn, "rcd": rcd, "rno": rno},
        ).mappings().fetchone()
        if st3 and st3["dno"]:
            return format_doc_no(st3["dno"])
    if vno and rno:
        pt1 = db.execute(
            text(
                """
                SELECT "DNOPT1" AS dno, "RDNPT1" AS rdn
                FROM iszdta."BIKPT1"
                WHERE "YARPT1" = :yr AND TRIM(COALESCE("CMPPT1", '')) = :cmp
                  AND TRIM(COALESCE("BRNPT1", '')) = :brn
                  AND TRIM(COALESCE("VNOPT1", '')) = :vno
                  AND TRIM(COALESCE("RNOPT1", '')) = :rno
                LIMIT 1
                """
            ),
            {"yr": year2, "cmp": cmp, "brn": brn, "vno": vno[:5], "rno": rno},
        ).mappings().fetchone()
        if pt1:
            if pt1["dno"]:
                return format_doc_no(pt1["dno"])
            if pt1["rdn"]:
                return format_doc_no(pt1["rdn"])
    return ""


def _resolve_partner_cascade(
    db: Session,
    template_type: str,
    year2: int,
    cmp: str,
    brn: str,
    dcd: str,
    dno: int,
    rvc: str,
    rcd: str,
    rno: str,
    cq_map: Dict[str, str],
    pe_map: Dict[str, str],
) -> Dict[str, str]:
    """
    Full AS/400 APR410 cascade:
      - APR410P: BIKPV1 -> BIKRT1 -> BIKAS2 -> GSKGMM (BIKVM1/BIKVM3 + BIKPT1/BIKST3)
      - APR411P/APR412P: BIKSV1 -> (BIKAM5 if dcd=='421' else BIKRT2) -> GSKGMM
                         (BIKCM1/BIKMAS/BIKAM3 + BIKSTY + BIKST3)
    """
    partner_code = ""
    partner_name = ""
    partner_tax_id = ""
    ref_doc_no = rno
    chassis_model = ""

    rno_num = int(rno) if rno and rno.isdigit() else 0

    if template_type == "APR410P":
        # 1. BIKPV1
        pv1 = None
        if rvc or rno:
            pv1 = db.execute(
                text(
                    """
                    SELECT TRIM(COALESCE("VNOPV1", '')) AS vno,
                           TRIM(COALESCE("RCDPV1", '')) AS rcd,
                           TRIM(COALESCE("RNOPV1", '')) AS rno,
                           TRIM(COALESCE("SERPV1", '')) AS ser
                    FROM iszdta."BIKPV1"
                    WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
                      AND TRIM(COALESCE("BRNPV1", '')) = :brn
                      AND TRIM(COALESCE("VNOPV1", '')) = :vno
                      AND TRIM(COALESCE("RNOPV1", '')) = :rno
                    LIMIT 1
                    """
                ),
                {"yr": year2, "cmp": cmp, "brn": brn, "vno": rvc[:5], "rno": rno},
            ).mappings().fetchone()
        if pv1:
            partner_code, partner_name, partner_tax_id = _lookup_vendor(db, pv1["vno"], cq_map)
            ref_doc_no = pv1["rno"] or ref_doc_no
            chassis_model = _lookup_chassis_model(db, pv1["ser"])
            extra_ref = _lookup_po_or_st3_ref(db, year2, cmp, brn, pv1["rcd"], pv1["rno"], pv1["vno"])
            if extra_ref and not ref_doc_no:
                ref_doc_no = extra_ref
            return {
                "partner_code": partner_code,
                "partner_name": partner_name,
                "partner_tax_id": partner_tax_id,
                "ref_doc_no": ref_doc_no,
                "chassis_model": chassis_model,
            }

        # 2. BIKRT1
        rt1 = None
        if rcd and rcd not in ("600", "601", "602", "603") and rno_num > 0:
            rt1 = db.execute(
                text(
                    """
                    SELECT TRIM(COALESCE("VNORT1", '')) AS vno,
                           TRIM(COALESCE("RRCRT1", '')) AS rrc,
                           "DNORT1" AS dno
                    FROM iszdta."BIKRT1"
                    WHERE "YARRT1" = :yr AND TRIM(COALESCE("CMPRT1", '')) = :cmp
                      AND TRIM(COALESCE("BRNRT1", '')) = :brn
                      AND TRIM(COALESCE("DCDRT1", '')) = :rcd
                      AND "DNORT1" = :dno
                    ORDER BY "SEQRT1" ASC
                    LIMIT 1
                    """
                ),
                {"yr": year2, "cmp": cmp, "brn": brn, "rcd": rcd, "dno": rno_num},
            ).mappings().fetchone()
        if rt1:
            partner_code, partner_name, partner_tax_id = _lookup_vendor(db, rt1["vno"], cq_map)
            ref_doc_no = rt1["rrc"] or ref_doc_no
            return {
                "partner_code": partner_code,
                "partner_name": partner_name,
                "partner_tax_id": partner_tax_id,
                "ref_doc_no": ref_doc_no,
                "chassis_model": chassis_model,
            }

        # 3. BIKAS2
        as2 = None
        if rcd and rno:
            as2 = db.execute(
                text(
                    """
                    SELECT TRIM(COALESCE("VNOAS2", '')) AS vno,
                           TRIM(COALESCE("RNOAS2", '')) AS rno
                    FROM iszdta."BIKAS2"
                    WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
                      AND TRIM(COALESCE("BRNAS2", '')) = :brn
                      AND TRIM(COALESCE("RCDAS2", '')) = :rcd
                      AND TRIM(COALESCE("RNOAS2", '')) = :rno
                    LIMIT 1
                    """
                ),
                {"cmp": cmp, "brn": brn, "rcd": rcd, "rno": rno},
            ).mappings().fetchone()
        if as2:
            partner_code, partner_name, partner_tax_id = _lookup_vendor(db, as2["vno"], cq_map)
            ref_doc_no = as2["rno"] or ref_doc_no
            return {
                "partner_code": partner_code,
                "partner_name": partner_name,
                "partner_tax_id": partner_tax_id,
                "ref_doc_no": ref_doc_no,
                "chassis_model": chassis_model,
            }

        # 4. Fallback HDRGMM -> BIKVM1/BIKVM3
        if rvc:
            partner_code, partner_name, partner_tax_id = _lookup_vendor(db, rvc, cq_map)
        return {
            "partner_code": partner_code,
            "partner_name": partner_name,
            "partner_tax_id": partner_tax_id,
            "ref_doc_no": ref_doc_no,
            "chassis_model": chassis_model,
        }

    # APR411P / APR412P cascade: BIKSV1 -> BIKAM5 / BIKRT2 -> GSKGMM
    sv1_rno = f"{dcd}/{rno}" if (dcd in ("902", "421") and rno and "/" not in rno) else rno
    sv1 = None
    if rvc or sv1_rno:
        sv1 = db.execute(
            text(
                """
                SELECT TRIM(COALESCE("CNOSV1", '')) AS cno,
                       TRIM(COALESCE("RCDSV1", '')) AS rcd,
                       TRIM(COALESCE("RNOSV1", '')) AS rno,
                       TRIM(COALESCE("SERSV1", '')) AS ser
                FROM iszdta."BIKSV1"
                WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
                  AND TRIM(COALESCE("BRNSV1", '')) = :brn
                  AND TRIM(COALESCE("CNOSV1", '')) = :cno
                  AND TRIM(COALESCE("RNOSV1", '')) = :rno
                LIMIT 1
                """
            ),
            {"yr": year2, "cmp": cmp, "brn": brn, "cno": rvc, "rno": sv1_rno},
        ).mappings().fetchone()
    if sv1:
        partner_code, partner_name, partner_tax_id = _lookup_customer_or_employee(
            db, sv1["cno"], brn, cq_map, pe_map
        )
        ref_doc_no = sv1["rno"] or ref_doc_no
        chassis_model = _lookup_chassis_model(db, sv1["ser"])
        extra_ref = _lookup_po_or_st3_ref(db, year2, cmp, brn, sv1["rcd"], sv1["rno"])
        if extra_ref and not ref_doc_no:
            ref_doc_no = extra_ref
        return {
            "partner_code": partner_code,
            "partner_name": partner_name,
            "partner_tax_id": partner_tax_id,
            "ref_doc_no": ref_doc_no,
            "chassis_model": chassis_model,
        }

    if dcd == "421":
        am5 = db.execute(
            text(
                """
                SELECT TRIM(COALESCE("CNOAM5", '')) AS cno,
                       TRIM(COALESCE("RDNAM5", '')) AS rdn,
                       TRIM(COALESCE("SERAM5", '')) AS ser
                FROM iszdta."BIKAM5"
                WHERE "YARAM5" = :yr AND TRIM(COALESCE("CMPAM5", '')) = :cmp
                  AND TRIM(COALESCE("BRNAM5", '')) = :brn
                  AND "DNOAM5" = :dno
                ORDER BY "SEQAM5" ASC
                LIMIT 1
                """
            ),
            {"yr": year2, "cmp": cmp, "brn": brn, "dno": dno},
        ).mappings().fetchone()
        if am5:
            partner_code, partner_name, partner_tax_id = _lookup_customer_or_employee(
                db, am5["cno"], brn, cq_map, pe_map
            )
            ref_doc_no = am5["rdn"] or ref_doc_no
            chassis_model = _lookup_chassis_model(db, am5["ser"])
            return {
                "partner_code": partner_code,
                "partner_name": partner_name,
                "partner_tax_id": partner_tax_id,
                "ref_doc_no": ref_doc_no,
                "chassis_model": chassis_model,
            }
    elif rcd and rcd not in ("601", "602", "603") and rno_num > 0:
        rt2 = db.execute(
            text(
                """
                SELECT TRIM(COALESCE("CNORT2", '')) AS cno,
                       TRIM(COALESCE("RRCRT2", '')) AS rrc
                FROM iszdta."BIKRT2"
                WHERE "YARRT2" = :yr AND TRIM(COALESCE("CMPRT2", '')) = :cmp
                  AND TRIM(COALESCE("BRNRT2", '')) = :brn
                  AND TRIM(COALESCE("DCDRT2", '')) = :rcd
                  AND "DNORT2" = :dno
                ORDER BY "SEQRT2" ASC
                LIMIT 1
                """
            ),
            {"yr": year2, "cmp": cmp, "brn": brn, "rcd": rcd, "dno": rno_num},
        ).mappings().fetchone()
        if rt2:
            partner_code, partner_name, partner_tax_id = _lookup_customer_or_employee(
                db, rt2["cno"], brn, cq_map, pe_map
            )
            ref_doc_no = rt2["rrc"] or ref_doc_no
            return {
                "partner_code": partner_code,
                "partner_name": partner_name,
                "partner_tax_id": partner_tax_id,
                "ref_doc_no": ref_doc_no,
                "chassis_model": chassis_model,
            }

    # Fallback HDRGMM
    if rvc:
        if rvc.startswith("1") or rvc.startswith("2"):
            partner_code, partner_name, partner_tax_id = _lookup_customer_or_employee(
                db, rvc, brn, cq_map, pe_map
            )
        else:
            partner_code, partner_name, partner_tax_id = _lookup_vendor(db, rvc, cq_map)
    return {
        "partner_code": partner_code,
        "partner_name": partner_name,
        "partner_tax_id": partner_tax_id,
        "ref_doc_no": ref_doc_no,
        "chassis_model": chassis_model,
    }


def get_apr410_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
    cmp = (company_code or "99").strip() or "99"
    years_data = lookup_years(db, cmp)
    extra_yrs = db.execute(
        text(
            """
            SELECT DISTINCT CAST("YARGMM" AS INTEGER) AS yr
            FROM iszdta."GSKGMM"
            WHERE "YARGMM" IS NOT NULL AND "YARGMM" > 0
            """
        )
    ).fetchall()
    year_set = set(years_data.get("years", []))
    for r in extra_yrs:
        if r[0] is not None and int(r[0]) > 0:
            year_set.add(int(r[0]) % 100)

    latest_row = db.execute(
        text(
            """
            SELECT
                CAST(COALESCE("YARGMM", 0) AS INTEGER) AS year,
                TRIM(COALESCE("CMPGMM", '')) AS company_code,
                TRIM(COALESCE("BRNGMM", '')) AS branch_code,
                TRIM(COALESCE("DCDGMM", '')) AS doc_code,
                CAST(COALESCE("DNOGMM", 0) AS INTEGER) AS doc_no,
                CAST(COALESCE("DDTGMM", 0) AS INTEGER) AS doc_date
            FROM iszdta."GSKGMM"
            WHERE TRIM(COALESCE("CMPGMM", '')) = :cmp
              AND COALESCE(TRIM("DCDGMM"), '') != ''
              AND COALESCE(NULLIF(TRIM("STSGMM"), ''), 'A') != 'I'
            ORDER BY "YARGMM" DESC, "DDTGMM" DESC, "DNOGMM" DESC
            LIMIT 1
            """
        ),
        {"cmp": cmp},
    ).mappings().fetchone()

    latest_voucher = None
    if latest_row:
        latest_voucher = {
            "year": int(latest_row["year"] or 0),
            "company_code": latest_row["company_code"],
            "branch_code": latest_row["branch_code"],
            "doc_code": latest_row["doc_code"],
            "doc_no": int(latest_row["doc_no"] or 0),
            "doc_no_formatted": format_doc_no(latest_row["doc_no"]),
            "doc_date_formatted": yymmdd_to_ddmmyy(latest_row["doc_date"]),
        }

    return {
        "companies": list_companies(db)["items"],
        "branches": list_branches_for_company(db, cmp),
        "doc_codes": list_doc_codes(db),
        "years": sorted(year_set, reverse=True),
        "latest_voucher": latest_voucher,
    }


def get_apr410_vouchers(
    db: Session,
    year: int = 26,
    company_code: str = "99",
    branch_code: str = "00",
    from_doc_code: Optional[str] = "",
    to_doc_code: Optional[str] = "",
    from_doc_no: int = 0,
    to_doc_no: int = 0,
) -> Dict[str, Any]:
    yr2 = normalize_year2(year)
    table_name = "GSKGMM" if yr2 >= 20 else "GMMX19"

    cmp = (company_code or "99").strip() or "99"
    brn = (branch_code or "").strip()
    fdcd = (from_doc_code or "").strip().upper()
    tdcd = (to_doc_code or "").strip().upper() or fdcd
    fdno = int(from_doc_no or 0)
    tdno = int(to_doc_no or 0)

    # Auto-fetch latest voucher if both from_doc_no and to_doc_no are 0
    if fdno == 0 and tdno == 0:
        l_conds = [
            'g."YARGMM" = :yr',
            'TRIM(COALESCE(g."CMPGMM", \'\')) = :cmp',
            'COALESCE(TRIM(g."DCDGMM"), \'\') != \'\'',
            'COALESCE(NULLIF(TRIM(g."STSGMM"), \'\'), \'A\') != \'I\'',
        ]
        l_params: Dict[str, Any] = {"yr": yr2, "cmp": cmp}
        if brn and brn.upper() != "ALL":
            l_conds.append('TRIM(COALESCE(g."BRNGMM", \'\')) = :brn')
            l_params["brn"] = brn
        if fdcd:
            l_conds.append('TRIM(COALESCE(g."DCDGMM", \'\')) >= :fdcd')
            l_conds.append('TRIM(COALESCE(g."DCDGMM", \'\')) <= :tdcd')
            l_params["fdcd"] = fdcd
            l_params["tdcd"] = tdcd
        latest = db.execute(
            text(
                f"""
                SELECT TRIM(COALESCE(g."DCDGMM", '')) AS dcd,
                       CAST(COALESCE(g."DNOGMM", 0) AS INTEGER) AS dno,
                       TRIM(COALESCE(g."BRNGMM", '')) AS brn
                FROM iszdta."{table_name}" g
                WHERE {" AND ".join(l_conds)}
                ORDER BY g."DDTGMM" DESC, g."DNOGMM" DESC
                LIMIT 1
                """
            ),
            l_params,
        ).mappings().fetchone()
        if not latest:
            return {"total": 0, "vouchers": []}
        fdno = tdno = int(latest["dno"])
        if not fdcd:
            fdcd = tdcd = latest["dcd"]
        if not brn:
            brn = latest["brn"]
    elif fdno > 0 and tdno == 0:
        tdno = fdno

    conds = [
        'g."YARGMM" = :yr',
        'TRIM(COALESCE(g."CMPGMM", \'\')) = :cmp',
        'COALESCE(TRIM(g."DCDGMM"), \'\') != \'\'',
        'COALESCE(NULLIF(TRIM(g."STSGMM"), \'\'), \'A\') != \'I\'',
    ]
    params: Dict[str, Any] = {"yr": yr2, "cmp": cmp}
    if brn and brn.upper() != "ALL":
        conds.append('TRIM(COALESCE(g."BRNGMM", \'\')) = :brn')
        params["brn"] = brn
    if fdcd:
        conds.append('TRIM(COALESCE(g."DCDGMM", \'\')) >= :fdcd')
        conds.append('TRIM(COALESCE(g."DCDGMM", \'\')) <= :tdcd')
        params["fdcd"] = fdcd
        params["tdcd"] = tdcd
    if fdno > 0:
        conds.append('g."DNOGMM" >= :fdno')
        params["fdno"] = fdno
    if tdno > 0:
        conds.append('g."DNOGMM" <= :tdno')
        params["tdno"] = tdno

    rows = db.execute(
        text(
            f"""
            SELECT
                CAST(COALESCE(g."YARGMM", 0) AS INTEGER) AS year,
                TRIM(COALESCE(g."CMPGMM", '')) AS company_code,
                TRIM(COALESCE(g."BRNGMM", '')) AS branch_code,
                TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                CAST(COALESCE(g."DNOGMM", 0) AS INTEGER) AS doc_no,
                CAST(COALESCE(g."SEQGMM", 0) AS INTEGER) AS seq_no,
                CAST(COALESCE(g."DDTGMM", 0) AS INTEGER) AS doc_date,
                TRIM(COALESCE(g."NARGMM", '')) AS narration,
                TRIM(COALESCE(g."RVCGMM", '')) AS ref_code,
                TRIM(COALESCE(g."RCDGMM", '')) AS ref_doc_code,
                TRIM(COALESCE(g."RNOGMM", '')) AS ref_doc_no,
                TRIM(COALESCE(g."PFXGMM", '')) AS prefix_code,
                TRIM(COALESCE(g."AGPGMM", '')) AS agp,
                TRIM(COALESCE(g."ASGGMM", '')) AS asg,
                TRIM(COALESCE(g."ATPGMM", '')) AS atp,
                TRIM(COALESCE(g."ARNGMM", '')) AS arn,
                TRIM(COALESCE(g."DCRGMM", '')) AS debit_credit,
                COALESCE(g."AMTGMM", 0) AS amount,
                TRIM(COALESCE(g."CHQGMM", '')) AS cheque_no,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name
            FROM iszdta."{table_name}" g
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(g."CMPGMM", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND TRIM(COALESCE(g."AGPGMM", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(g."ASGGMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(g."ATPGMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(g."ARNGMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {" AND ".join(conds)}
            ORDER BY g."CMPGMM" ASC, g."BRNGMM" ASC, g."DCDGMM" ASC, g."DNOGMM" ASC, g."SEQGMM" ASC
            """
        ),
        params,
    ).mappings().fetchall()

    if not rows:
        return {"total": 0, "vouchers": []}

    cm_map = _load_bikcde_map(db, "CM")
    bn_map = _load_bikcde_map(db, "BN")
    cq_map = _load_bikcde_map(db, "CQ")
    pe_map = _load_bikcde_map(db, "PE")
    dc_map = load_doc_name_map(db)
    org_cmps = {c["code"]: c["name"] for c in list_companies(db)["items"]}
    org_brns = {b["code"]: b["name"] for b in list_branches_for_company(db, cmp)}

    grouped: Dict[Tuple[str, str, str, int], List[Dict[str, Any]]] = {}
    order_keys: List[Tuple[str, str, str, int]] = []
    for r in rows:
        key = (r["company_code"], r["branch_code"], r["doc_code"], int(r["doc_no"] or 0))
        if key not in grouped:
            grouped[key] = []
            order_keys.append(key)
        grouped[key].append(dict(r))

    vouchers: List[Dict[str, Any]] = []
    for key in order_keys:
        v_cmp, v_brn, v_dcd, v_dno = key
        v_rows = grouped[key]
        first = v_rows[0]
        template_type = resolve_template_type(v_dcd)
        voucher_prefix = resolve_voucher_prefix(v_cmp, v_brn)

        # Prefer first non-blank rvc/rcd/rno across lines for partner cascade
        hdr_rvc = next((x["ref_code"] for x in v_rows if x["ref_code"]), "")
        hdr_rcd = next((x["ref_doc_code"] for x in v_rows if x["ref_doc_code"]), "")
        hdr_rno = next((x["ref_doc_no"] for x in v_rows if x["ref_doc_no"]), "")

        partner_info = _resolve_partner_cascade(
            db=db,
            template_type=template_type,
            year2=yr2,
            cmp=v_cmp,
            brn=v_brn,
            dcd=v_dcd,
            dno=v_dno,
            rvc=hdr_rvc,
            rcd=hdr_rcd,
            rno=hdr_rno,
            cq_map=cq_map,
            pe_map=pe_map,
        )

        lines = []
        tot_dr = 0.0
        tot_cr = 0.0
        cheque_list: List[str] = []
        seen_cheques = set()

        for r in v_rows:
            compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
            full_acc = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
            amt = float(r["amount"] or 0)
            dr = amt if r["debit_credit"] == "D" else 0.0
            cr = amt if r["debit_credit"] == "C" else 0.0
            tot_dr += dr
            tot_cr += cr
            chq = (r["cheque_no"] or "").strip()
            if chq and chq not in seen_cheques:
                seen_cheques.add(chq)
                cheque_list.append(chq)
            lines.append(
                {
                    "seq_no": int(r["seq_no"] or 0),
                    "prefix_code": normalize_prefix(r["prefix_code"]),
                    "account_code": compact,
                    "full_account_code": full_acc,
                    "account_name": r["thai_name"] or r["eng_name"] or full_acc,
                    "narration": r["narration"] or "",
                    "cheque_no": chq,
                    "debit": round(dr, 2),
                    "credit": round(cr, 2),
                    "ref_code": r["ref_code"] or "",
                }
            )

        vouchers.append(
            {
                "template_type": template_type,
                "voucher_prefix": voucher_prefix,
                "company_code": v_cmp,
                "company_name": cm_map.get(v_cmp) or org_cmps.get(v_cmp, v_cmp),
                "branch_code": v_brn,
                "branch_name": bn_map.get(f"{v_cmp}{v_brn}") or org_brns.get(v_brn, v_brn),
                "doc_code": v_dcd,
                "doc_name": dc_map.get(v_dcd, v_dcd),
                "doc_no": v_dno,
                "doc_no_formatted": format_doc_no(v_dno),
                "doc_date_formatted": yymmdd_to_ddmmyy(first["doc_date"]),
                "partner_code": partner_info["partner_code"],
                "partner_name": partner_info["partner_name"],
                "partner_tax_id": partner_info["partner_tax_id"],
                "ref_doc_no": partner_info["ref_doc_no"],
                "cheque_nos": cheque_list,
                "chassis_model": partner_info["chassis_model"],
                "total_debit": round(tot_dr, 2),
                "total_credit": round(tot_cr, 2),
                "lines": lines,
            }
        )

    return {"total": len(vouchers), "vouchers": vouchers}
