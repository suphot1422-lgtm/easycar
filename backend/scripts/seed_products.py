import sys
import os

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from sqlalchemy.orm import Session
from app.database import engine, Base
from app.models import SetupProduct

def seed():
    # Make sure tables are created
    Base.metadata.create_all(bind=engine)
    
    products = [
        # Vehicles
        {
            "company": "99",
            "item_no": "TY-CAMRY-2.0G",
            "thai_name_line1": "โตโยต้า แคมรี่ 2.0G",
            "thai_name_line2": "รุ่นเริ่มต้น สเปกหรูหรา",
            "eng_name_line1": "Toyota Camry 2.0G",
            "eng_name_line2": "Luxury Executive Sedan",
            "unit_name_th1": "คัน",
            "unit_name_en1": "Unit",
            "conv_qty1": 1.0,
            "conv_qty2": 1.0,
            "std_cost1": 1250000.00,
            "avg_cost1": 1250000.00,
            "price1": 1479000.00,
            "crit_stock1": 2,
            "def_whs": "A01",
            "pct_commission": 1.5,
            "item_class": "1", # รถเก๋ง
            "lot_process": "N",
            "update_stock": "Y",
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "item_no": "TY-ALTIS-1.8G",
            "thai_name_line1": "โตโยต้า อัลติส 1.8G",
            "thai_name_line2": "ซีดานครอบครัวยอดนิยม",
            "eng_name_line1": "Toyota Altis 1.8G",
            "eng_name_line2": "Popular Family Sedan",
            "unit_name_th1": "คัน",
            "unit_name_en1": "Unit",
            "conv_qty1": 1.0,
            "conv_qty2": 1.0,
            "std_cost1": 820000.00,
            "avg_cost1": 820000.00,
            "price1": 979000.00,
            "crit_stock1": 5,
            "def_whs": "A01",
            "pct_commission": 1.2,
            "item_class": "1", # รถเก๋ง
            "lot_process": "N",
            "update_stock": "Y",
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "item_no": "IS-DMAX-CAB4",
            "thai_name_line1": "อีซูซุ ดีแมคซ์ แค็บโฟร์ 1.9 Ddi",
            "thai_name_line2": "กระบะ 4 ประตูประหยัดน้ำมัน",
            "eng_name_line1": "Isuzu D-Max Cab4 1.9 Ddi",
            "eng_name_line2": "Double Cab Pick-up Truck",
            "unit_name_th1": "คัน",
            "unit_name_en1": "Unit",
            "conv_qty1": 1.0,
            "conv_qty2": 1.0,
            "std_cost1": 710000.00,
            "avg_cost1": 715000.00,
            "price1": 865000.00,
            "crit_stock1": 4,
            "def_whs": "A02",
            "pct_commission": 2.0,
            "item_class": "2", # รถกระบะ
            "lot_process": "N",
            "update_stock": "Y",
            "status": "A",
            "created_by": "SEED"
        },
        # Accessories (ของแถม)
        {
            "company": "99",
            "item_no": "ACC-FLOOR-MATS",
            "thai_name_line1": "พรมปูพื้นรถยนต์เข้ารูป 5D",
            "thai_name_line2": "สีดำด้ายแดง กันน้ำสะท้อนน้ำ",
            "eng_name_line1": "5D Waterproof Floor Mats",
            "eng_name_line2": "Black with Red Stitching",
            "unit_name_th1": "ชุด",
            "unit_name_en1": "Set",
            "conv_qty1": 1.0,
            "conv_qty2": 1.0,
            "std_cost1": 1200.00,
            "avg_cost1": 1250.00,
            "price1": 2500.00,
            "crit_stock1": 20,
            "def_whs": "B01",
            "pct_commission": 0.0,
            "item_class": "0", # ของแถม
            "lot_process": "N",
            "update_stock": "Y",
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "item_no": "ACC-FILM-3M",
            "thai_name_line1": "ฟิล์มเซรามิคกันความร้อน 3M Crystalline",
            "thai_name_line2": "บานหน้า 40% รอบคัน 60%",
            "eng_name_line1": "3M Crystalline Ceramic Film",
            "eng_name_line2": "40% Windshield / 60% Sides",
            "unit_name_th1": "รอบ",
            "unit_name_en1": "Roll",
            "conv_qty1": 1.0,
            "conv_qty2": 1.0,
            "std_cost1": 2800.00,
            "avg_cost1": 2900.00,
            "price1": 5500.00,
            "crit_stock1": 10,
            "def_whs": "B01",
            "pct_commission": 0.0,
            "item_class": "0", # ของแถม
            "lot_process": "N",
            "update_stock": "Y",
            "status": "A",
            "created_by": "SEED"
        },
        # Fluids with 3 unit levels
        {
            "company": "99",
            "item_no": "OIL-SYN-5W30",
            "thai_name_line1": "น้ำมันเครื่องสังเคราะห์แท้ 5W-30 Super",
            "thai_name_line2": "สำหรับเครื่องยนต์ดีเซลคอมมอนเรล",
            "eng_name_line1": "Fully Synthetic Engine Oil 5W-30 Super",
            "eng_name_line2": "Commonrail Diesel Engine Lubricant",
            
            # Units (Level 1, 2, 3)
            "unit_name_th1": "กล่อง",
            "unit_name_th2": "แกลลอน",
            "unit_name_th3": "ลิตร",
            "unit_name_en1": "Box",
            "unit_name_en2": "Gallon",
            "unit_name_en3": "Litre",
            
            # Ratios (1 Box = 6 Gallons, 1 Gallon = 4 Litres)
            "conv_qty1": 6.0,
            "conv_qty2": 4.0,
            
            # Costs & Prices for each tier
            "std_cost1": 4800.00, # Cost per Box
            "std_cost2": 800.00,  # Cost per Gallon (4800 / 6)
            "std_cost3": 200.00,  # Cost per Litre (800 / 4)
            
            "avg_cost1": 4860.00,
            "avg_cost2": 810.00,
            "avg_cost3": 202.50,
            
            "price1": 7200.00,  # Price per Box
            "price2": 1250.00,  # Price per Gallon
            "price3": 320.00,   # Price per Litre
            
            "crit_stock1": 5,
            "crit_stock2": 30,
            "crit_stock3": 120,
            "def_whs": "C01",
            
            "pct_commission": 0.5,
            "item_class": "E", # อะไหล่/พัสดุ
            "lot_process": "Y",
            "lot_calculation_method": "1", # FIFO
            "update_stock": "Y",
            "status": "A",
            "created_by": "SEED"
        }
    ]
    
    with Session(engine) as db:
        # Clear existing
        db.query(SetupProduct).delete()
        db.commit()
        
        # Insert
        print("Seeding products...")
        for p in products:
            db.add(SetupProduct(**p))
        db.commit()
        print(f"SUCCESS: Seeded {len(products)} products into database!")

if __name__ == "__main__":
    seed()
