import sys
from unittest.mock import patch, MagicMock

# Mock firebirdsql module before importing migration script
sys.modules['firebirdsql'] = MagicMock()

from sqlalchemy.orm import Session
from app.models import SetupRedPlate

# Import the migration function we want to test
from scripts.import_red_plates_docker import import_red_plates


def test_legacy_red_plates_migration_mapping(db_session: Session):
    """
    Test that the legacy Firebird import script correctly maps and cleans 
    data from MT_ERPRM1 into SetupRedPlate model fields.
    """
    # 1. Mock legacy Firebird row data
    # Columns description representing MT_ERPRM1 structure
    mock_description = [
        ('CMPRM1',), # Company
        ('BRNRM1',), # Branch
        ('REGRM1',), # Plate Reg No prefix
        ('RGNRM1',), # Plate Reg No running number
        ('PRVRM1',), # Province
        ('AVLRM1',), # Available flag (Y/N)
        ('STSRM1',), # Status flag (1=Active, 2=Inactive)
        ('PDTRM1',), # Book No
        ('PATRM1',), # Plate status details
        ('NARRM1',), # Memo / Narrative
    ]
    
    # 2 rows: one active & available, one inactive & in_use
    mock_rows = [
        ('99', '9900', 'ก-9999', '101', 'ภูเก็ต', 'Y', '1', 'BK-001', 'ปกติ', 'ป้ายแดงยืมใช้งาน'),
        ('99', '9901', 'ก-1234', '102', 'พังงา', 'N', '2', 'BK-002', 'ชำรุด', 'รอซ่อมแซม')
    ]

    # 2. Set up the patch for firebirdsql.connect
    with patch('firebirdsql.connect') as mock_connect:
        mock_con = MagicMock()
        mock_cur = MagicMock()
        
        mock_cur.description = mock_description
        mock_cur.fetchall.return_value = mock_rows
        mock_con.cursor.return_value = mock_cur
        mock_connect.return_value = mock_con

        # Also patch SQLAlchemy engine to use our SQLite test db session
        # so that it writes to the test db instead of the actual database
        with patch('scripts.import_red_plates_docker.engine', db_session.bind):
            # Run the import logic
            import_red_plates()

    # 3. Assertions: check that records were successfully written to the SQLite test db
    db_items = db_session.query(SetupRedPlate).order_by(SetupRedPlate.plate_no).all()
    assert len(db_items) == 2

    # Row 1 check
    item1 = db_items[0] # ก-1234 102
    assert item1.company == "99"
    assert item1.branch == "9901"
    assert item1.plate_no == "ก-1234 102"
    assert item1.province == "พังงา"
    assert item1.region == "102"
    assert item1.plate_status == "ชำรุด"
    assert item1.book_no == "BK-002"
    assert item1.available == "N"
    assert item1.status == "I"  # STSRM1='2' -> status='I'
    assert item1.memo == "รอซ่อมแซม"

    # Row 2 check
    item2 = db_items[1] # ก-9999 101
    assert item2.company == "99"
    assert item2.branch == "9900"
    assert item2.plate_no == "ก-9999 101"
    assert item2.province == "ภูเก็ต"
    assert item2.book_no == "BK-001"
    assert item2.available == "Y"
    assert item2.status == "A"  # STSRM1='1' -> status='A'
    assert item2.memo == "ป้ายแดงยืมใช้งาน"
