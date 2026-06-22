from fastapi import APIRouter, Depends, Query, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from urllib.parse import quote

from app.database import get_db
from app.services.reports import generate_excel_report

router = APIRouter(prefix="/setup1/reports", tags=["System Reports"])

# Valid report types map
REPORT_NAMES = {
    "opening-inventory": "Opening_Inventory_Report",
    "frame-numbers": "Frame_Number_Registry_Report",
    "ar-outstanding": "AR_Outstanding_Balance_Report",
    "ar-payments": "AR_Payment_History_Report",
    "ap-outstanding": "AP_Outstanding_Balance_Report",
    "ap-payments": "AP_Payment_History_Report",
    "input-tax-outstanding": "Input_Tax_Outstanding_Report"
}

@router.get("/{report_type}/export", summary="Export system setup reports to Excel")
def export_setup_report(
    report_type: str,
    company: str | None = Query(None),
    branch: str | None = Query(None),
    claimed: str | None = Query(None),
    search: str | None = Query(None),
    db: Session = Depends(get_db)
):
    if report_type not in REPORT_NAMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid report type. Supported types: {list(REPORT_NAMES.keys())}"
        )
        
    try:
        filters = {
            "company": company,
            "branch": branch,
            "claimed": claimed,
            "search": search
        }
        
        excel_stream = generate_excel_report(report_type, filters, db)
        
        base_filename = REPORT_NAMES[report_type]
        timestamp = datetime_str = datetime_str = datetime_str = datetime_str = datetime_str = ""
        try:
            from datetime import datetime
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        except Exception:
            pass
            
        filename = f"{base_filename}_{timestamp}.xlsx"
        
        # URL encode the filename for RFC 5987 compatibility in headers
        encoded_filename = quote(filename)
        
        return StreamingResponse(
            excel_stream,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={
                "Content-Disposition": f"attachment; filename*=UTF-8''{encoded_filename}",
                "Access-Control-Expose-Headers": "Content-Disposition"
            }
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate Excel report: {str(e)}"
        )
