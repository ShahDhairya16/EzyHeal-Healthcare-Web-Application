from flask import Flask, request, jsonify, send_from_directory, send_file, Blueprint
from flask_cors import CORS
from werkzeug.utils import secure_filename
from datetime import datetime, timedelta
import sqlite3
import hashlib
import os
import json
import random
import requests
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import smtplib
import google.generativeai as genai
# from hospital_appointments import hospital_bp
from lab_test_bookings import lab_test_bp
import threading
import time

app = Flask(__name__)
CORS(app)  # Enable CORS for frontend
app.static_folder = 'images'  # Serve static files from the 'images' directory


# Explicit static image route (serves files from ./images at /static/...)
@app.route('/static/<path:filename>')
def serve_static_images(filename):
    images_dir = os.path.join(app.root_path, 'images')
    return send_from_directory(images_dir, filename)


@app.route('/images/list')
def list_images():
    images_dir = os.path.join(app.root_path, 'images')
    try:
        files = os.listdir(images_dir)
    except Exception:
        files = []
    return jsonify({'images': files})


@app.route('/imgdebug')
def img_debug():
    images_dir = os.path.join(app.root_path, 'images')
    expected = [f'm{i}.jpg' for i in range(1, 11)] + [f'm{i}.jpeg' for i in range(1, 11)]
    data = []
    for name in expected:
        path = os.path.join(images_dir, name)
        exists = os.path.exists(path)
        try:
            size = os.path.getsize(path) if exists else None
        except Exception:
            size = None
        data.append({'name': name, 'exists': exists, 'path': path, 'size': size})
    return jsonify({'debug': data})

# Database file
DB_FILE = 'ezyheal.db'

# ==================== HOSPITAL APPOINTMENTS DATA ====================
# Hospital data
HOSPITALS = {
    'civil-hospital': {
        'name': 'Civil Hospital Ahmedabad',
        'address': 'Ellis Bridge, Ahmedabad, Gujarat',
        'phone': '+91-79-2754-5454'
    },
    'sgh': {
        'name': 'Smt. Sarojini Devi Charitable Hospital',
        'address': 'Opp. Lal Darwaza, Ahmedabad, Gujarat',
        'phone': '+91-79-2156-2156'
    },
    'ggh': {
        'name': 'GCS Medical College Hospital',
        'address': 'Chandkheda, Ahmedabad, Gujarat',
        'phone': '+91-79-2889-8989'
    },
    'sbh': {
        'name': 'Safdarjung Hospital Branch',
        'address': 'Mithakhali Six Roads, Ahmedabad, Gujarat',
        'phone': '+91-79-2656-5656'
    }
}

# Time slots available for hospital appointments
HOSPITAL_TIME_SLOTS = ['09:00 AM', '10:30 AM', '02:00 PM', '04:00 PM']


def get_db_conn():
    """Create a SQLite connection with a generous busy timeout and WAL mode.

    Using a helper keeps all write-heavy endpoints (like OTP flows) from failing
    with the "database is locked" error when multiple requests overlap.
    """
    conn = sqlite3.connect(DB_FILE, timeout=15, check_same_thread=False)
    conn.execute('PRAGMA journal_mode=WAL;')
    conn.execute('PRAGMA busy_timeout = 15000;')
    return conn

# Email Configuration - Hardcoded for OTP sending
EMAIL_ADDRESS = 'ezy.heal12@gmail.com'
EMAIL_PASSWORD = 'toyzdhhngmxxxlby'
SMTP_SERVER = 'smtp.gmail.com'
SMTP_PORT = 587
OTP_DEV_CONSOLE_FALLBACK = True

# Razorpay Configuration
RAZORPAY_KEY_ID = ''
RAZORPAY_KEY_SECRET = ''

# Admin Configuration
ADMIN_USERNAME = 'admin'
ADMIN_PASSWORD = 'admin123'

# ==================== GEMINI AI CONFIGURATION ====================
# Configure Google Gemini API
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', 'AIzaSyB-Z2b3qvI9-HF7RKwrpbAE3HavQHLIWtk')

# Initialize Gemini client and auto-select a compatible model
try:
    genai.configure(api_key=GEMINI_API_KEY)
    GEMINI_ENABLED = GEMINI_API_KEY and GEMINI_API_KEY != 'YOUR_GEMINI_API_KEY_HERE'

    GEMINI_MODEL = None
    if GEMINI_ENABLED:
        try:
            # Try to list models and pick one that supports generateContent
            models_info = genai.list_models()
            chosen = None
            for m in models_info:
                try:
                    name = m.get('name') if isinstance(m, dict) else getattr(m, 'name', None)
                    supports = m.get('supported_generation_methods') if isinstance(m, dict) else getattr(m, 'supported_generation_methods', None)
                except Exception:
                    name = None
                    supports = None

                if name and supports and 'generateContent' in supports:
                    chosen = name
                    break

            # Fallback order if list_models didn't return expected structure
            fallback_candidates = [
                'models/gemini-3-pro-preview',
                'models/gemini-3-flash-preview',
                'models/gemini-2.5-flash-preview-09-2025',
                'models/gemini-2.5-flash-lite-preview-09-2025',
            ]
            if not chosen:
                for c in fallback_candidates:
                    try:
                        # try creating the model handle to test availability
                        test_model = genai.GenerativeModel(c)
                        chosen = c
                        break
                    except Exception:
                        continue

            if chosen:
                GEMINI_MODEL = genai.GenerativeModel(chosen)
                print(f"Using Gemini model: {chosen}")
            else:
                print("No compatible Gemini model found via API list or fallbacks.")
                GEMINI_ENABLED = False
        except Exception as e:
            print(f"Warning: Failed to list/select Gemini model: {e}")
            GEMINI_ENABLED = False
except Exception as e:
    print(f"Warning: Gemini AI initialization failed: {e}")
    GEMINI_ENABLED = False


def call_gemini(prompt):
    """Call the configured Gemini model and return (text, error_message).
    If the call fails, attempt to list available models for debugging (best-effort).
    """
    try:
        resp = GEMINI_MODEL.generate_content(prompt)
        return getattr(resp, 'text', str(resp)), None
    except Exception as e:
        err = str(e)
        print(f"Gemini API error: {err}")
        # Try to list available models (may fail if API/method not available)
        try:
            models_info = genai.list_models()
            try:
                model_names = ', '.join([m['name'] if isinstance(m, dict) and 'name' in m else str(m) for m in models_info])
            except Exception:
                model_names = str(models_info)
            print(f"Available models: {model_names}")
            err = f"{err}. Available models: {model_names}"
        except Exception as e2:
            print(f"Could not list models: {e2}")
        return None, err

AGE_RESTRICTED_ITEMS = ['alcohol', 'tobacco', 'prescription_drugs']

def init_db():
    """Initialize the database with essential tables for EzyHeal"""
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    
    # Users table with profile enhancements
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            phone TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            age INTEGER,
            gender TEXT,
            user_type TEXT DEFAULT 'customer',
            is_active INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # OTP table (supports both email and phone)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS otps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone TEXT,
            email TEXT,
            otp TEXT NOT NULL,
            expires_at TIMESTAMP NOT NULL,
            verified INTEGER DEFAULT 0,
            otp_type TEXT DEFAULT 'phone',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # --- Migration guard: add missing columns if DB pre-dates unified OTP ---
    cursor.execute("PRAGMA table_info(otps)")
    otp_columns = {row[1] for row in cursor.fetchall()}
    if 'email' not in otp_columns:
        cursor.execute("ALTER TABLE otps ADD COLUMN email TEXT")
    if 'otp_type' not in otp_columns:
        cursor.execute("ALTER TABLE otps ADD COLUMN otp_type TEXT DEFAULT 'phone'")
    
    # Labs table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS labs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            address TEXT NOT NULL,
            phone TEXT,
            email TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Medicines table with inventory
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS medicines (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            price REAL NOT NULL,
            img TEXT,
            description TEXT,
            usage TEXT,
            side_effects TEXT,
            stock_quantity INTEGER DEFAULT 100,
            requires_prescription INTEGER DEFAULT 0,
            age_restricted INTEGER DEFAULT 0,
            category TEXT,
            rating REAL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Lab tests table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS lab_tests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            price REAL NOT NULL,
            img TEXT,
            description TEXT,
            category TEXT,
            stock_quantity INTEGER DEFAULT 100,
            rating REAL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Appointments table (for lab test bookings and hospital appointments)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS appointments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            lab_id INTEGER,
            test_id INTEGER,
            appointment_type TEXT,
            appointment_date TIMESTAMP NOT NULL,
            appointment_time TEXT,
            status TEXT DEFAULT 'scheduled',
            notes TEXT,
            confirmation_fee REAL DEFAULT 100.0,
            payment_status TEXT DEFAULT 'pending',
            payment_id TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id),
            FOREIGN KEY (lab_id) REFERENCES labs (id),
            FOREIGN KEY (test_id) REFERENCES lab_tests (id)
        )
    ''')
    
    # Check if payment columns exist and add if missing
    cursor.execute("PRAGMA table_info(appointments)")
    appointment_columns = [col[1] for col in cursor.fetchall()]
    if 'confirmation_fee' not in appointment_columns:
        cursor.execute("ALTER TABLE appointments ADD COLUMN confirmation_fee REAL DEFAULT 100.0")
    if 'payment_status' not in appointment_columns:
        cursor.execute("ALTER TABLE appointments ADD COLUMN payment_status TEXT DEFAULT 'pending'")
    if 'payment_id' not in appointment_columns:
        cursor.execute("ALTER TABLE appointments ADD COLUMN payment_id TEXT")
    if 'appointment_type' not in appointment_columns:
        cursor.execute("ALTER TABLE appointments ADD COLUMN appointment_type TEXT")
    
    # Ratings & Reviews table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            product_type TEXT,
            rating INTEGER NOT NULL,
            review_text TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )
    ''')
    
    # Payment History table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS payment_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            appointment_id INTEGER,
            amount REAL NOT NULL,
            payment_method TEXT,
            transaction_id TEXT,
            status TEXT DEFAULT 'completed',
            invoice_number TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id),
            FOREIGN KEY (appointment_id) REFERENCES appointments (id)
        )
    ''')
    
    # Check and add missing columns to payment_history table
    cursor.execute("PRAGMA table_info(payment_history)")
    payment_columns = [col[1] for col in cursor.fetchall()]
    if 'appointment_id' not in payment_columns:
        cursor.execute("ALTER TABLE payment_history ADD COLUMN appointment_id INTEGER")
    if 'customer_email' not in payment_columns:
        cursor.execute("ALTER TABLE payment_history ADD COLUMN customer_email TEXT")
    if 'customer_phone' not in payment_columns:
        cursor.execute("ALTER TABLE payment_history ADD COLUMN customer_phone TEXT")
    
    # Orders table for medicine purchases
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            items TEXT NOT NULL,
            subtotal REAL NOT NULL,
            delivery_charge REAL DEFAULT 50.0,
            total REAL NOT NULL,
            status TEXT DEFAULT 'pending',
            payment_method TEXT,
            payment_status TEXT DEFAULT 'pending',
            shipping_address TEXT,
            customer_name TEXT,
            customer_email TEXT,
            customer_phone TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )
    ''')
    
    # Initialize labs data
    try:
        cursor.execute("SELECT COUNT(*) FROM labs")
        lab_count = cursor.fetchone()[0]
        
        if lab_count == 0:
            labs_data = [
                ('Dr. Lal PathLabs - Ahmedabad', 'C.G. Road, Navrangpura, Ahmedabad, Gujarat 380009', '+91-79-2630-1234', 'ahmedabad@lalpathlabs.com'),
                ('SRL Diagnostics - SG Highway', 'SG Highway, Near Pakwan Circle, Ahmedabad, Gujarat 380015', '+91-79-4040-8080', 'ahmedabad@srldiagnostics.com'),
                ('Metropolis Healthcare - Vastrapur', 'Vastrapur Lake Road, Near Star Bazaar, Ahmedabad, Gujarat 380015', '+91-79-2630-5555', 'vastrapur@metropolishealthcare.com'),
                ('Thyrocare Technologies - Satellite', 'Satellite Road, Near ISKON Temple, Ahmedabad, Gujarat 380015', '+91-79-2926-7777', 'satellite@thyrocare.com'),
                ('Apollo Diagnostics - Prahlad Nagar', 'Corporate Road, Prahlad Nagar, Ahmedabad, Gujarat 380015', '+91-79-4891-0000', 'prahladnagar@apollodiagnostics.com'),
                ('Neuberg Diagnostics - Bopal', 'Bopal Road, Near Sindhu Bhavan, Ahmedabad, Gujarat 380058', '+91-79-4000-6666', 'bopal@neubergdiagnostics.com'),
                ('Core Diagnostics - Maninagar', 'Maninagar East, Near Kankariya Lake, Ahmedabad, Gujarat 380008', '+91-79-2528-9999', 'maninagar@corediagnostics.com'),
                ('Pathkind Labs - Ghatlodia', 'Ghatlodia Cross Roads, Near Rajpath Club, Ahmedabad, Gujarat 380061', '+91-79-2758-3333', 'ghatlodia@pathkind.com'),
                ('Ganesh Diagnostics - Ellisbridge', 'Ellisbridge, Near Gujarat College, Ahmedabad, Gujarat 380006', '+91-79-2656-1234', 'ellisbridge@ganeshdiagnostics.com'),
                ('Suburban Diagnostics - Bodakdev', 'Bodakdev, SG Highway, Near Himalaya Mall, Ahmedabad, Gujarat 380054', '+91-79-4000-2222', 'bodakdev@suburbandiagnostics.com'),
                ('DDRC SRL - Science City', 'Science City Road, Sola, Ahmedabad, Gujarat 380060', '+91-79-2970-4444', 'sciencecity@ddrcsrl.com'),
                ('Reliable Labs - Naranpura', 'Naranpura, Near Gujarat University, Ahmedabad, Gujarat 380013', '+91-79-2630-7777', 'naranpura@reliablelabs.com'),
                ('Quest Diagnostics - Thaltej', 'Thaltej Cross Roads, Near Sukan Mall, Ahmedabad, Gujarat 380054', '+91-79-4000-5555', 'thaltej@questdiagnostics.com'),
                ('Oncquest Labs - Ambawadi', 'Ambawadi, Near Nehru Bridge, Ahmedabad, Gujarat 380015', '+91-79-2656-8888', 'ambawadi@oncquest.com'),
                ('Vijaya Diagnostics - Vastral', 'Vastral, Ahmedabad-Gandhinagar Highway, Ahmedabad, Gujarat 382418', '+91-79-2970-3333', 'vastral@vijayapathlabs.com')
            ]
            
            cursor.executemany('''
                INSERT INTO labs (name, address, phone, email)
                VALUES (?, ?, ?, ?)
            ''', labs_data)
            print("✓ Initialized labs data successfully!")
            
    except Exception as e:
        print(f"Error initializing labs: {e}")
    
    # Initialize lab tests data
    try:
        cursor.execute("SELECT COUNT(*) FROM lab_tests")
        test_count = cursor.fetchone()[0]
        
        if test_count == 0:
            lab_tests_data = [
                ('Full Body Checkup', 1999, 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=400&h=400&fit=crop', 'Comprehensive health screening including 70+ parameters.', 'Preventive Health', 4.5),
                ('Diabetes Screening', 499, 'https://images.unsplash.com/photo-1593491034932-844ab981ed7c?w=400&h=400&fit=crop', 'Complete diabetes profile including HbA1c and glucose levels.', 'Diabetes', 4.4),
                ('COVID-19 RT-PCR', 700, 'https://images.unsplash.com/photo-1584483766114-2cea6facdf57?w=400&h=400&fit=crop', 'Gold standard test for detecting active COVID-19 infection.', 'Infectious Disease', 4.6),
                ('Thyroid Profile', 550, 'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=400&fit=crop', 'Complete thyroid function test including T3, T4, and TSH.', 'Hormone Tests', 4.3),
                ('Heart Health Test', 1200, 'https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?w=400&h=400&fit=crop', 'Cardiac risk assessment with lipid profile and ECG.', 'Cardiology', 4.5),
                ('Liver Function Test', 800, 'https://images.unsplash.com/photo-1582719471384-894fbb16e074?w=400&h=400&fit=crop', 'Evaluates liver health through enzyme and protein levels.', 'Liver Health', 4.2),
                ('Vitamin D Deficiency', 1100, 'https://images.unsplash.com/photo-1585435557343-3b092031a831?w=400&h=400&fit=crop', 'Measures Vitamin D levels in blood for bone health assessment.', 'Vitamins', 4.4),
                ('CBC (Blood Test)', 300, 'https://images.unsplash.com/photo-1615461066841-6116e61058f4?w=400&h=400&fit=crop', 'Complete Blood Count measuring RBC, WBC, platelets, and hemoglobin.', 'Basic Tests', 4.3),
                ('Kidney Profile', 950, 'https://images.unsplash.com/photo-1631815588090-d4bfec5b1ccb?w=400&h=400&fit=crop', 'Comprehensive kidney function evaluation.', 'Kidney Health', 4.2),
                ('Bone Health Scan', 2500, 'https://images.unsplash.com/photo-1530497610245-94d3c16cda28?w=400&h=400&fit=crop', 'DEXA scan for bone density and osteoporosis screening.', 'Radiology', 4.6),
                ('Blood Pressure Check', 150, 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1f?w=400&h=400&fit=crop', 'Quick blood pressure monitoring for hypertension screening.', 'Basic Tests', 4.1),
                ('Vitamin B12 Test', 650, 'https://images.unsplash.com/photo-1559757175-7cb057fba93c?w=400&h=400&fit=crop', 'Tests for Vitamin B12 deficiency causing fatigue and weakness.', 'Vitamins', 4.3),
                ('Iron Deficiency Panel', 750, 'https://images.unsplash.com/photo-1617634667039-8861573c6e39?w=400&h=400&fit=crop', 'Complete iron profile including serum iron, TIBC, and ferritin.', 'Hematology', 4.4),
                ('Cancer Markers (Basic)', 2200, 'https://images.unsplash.com/photo-1631815588090-d4bfec5b1ccb?w=400&h=400&fit=crop', 'Basic tumor marker screening for early cancer detection.', 'Oncology', 4.7),
                ('Allergy Test Panel', 3500, 'https://images.unsplash.com/photo-1556742502-ec7c0e9f34b1?w=400&h=400&fit=crop', 'Tests for 50+ common allergens including food and environmental.', 'Allergy', 4.5),
                ('Hepatitis Profile', 950, 'https://images.unsplash.com/photo-1582719508461-905c673771fd?w=400&h=400&fit=crop', 'Comprehensive screening for Hepatitis A, B, and C.', 'Infectious Disease', 4.4),
                ('Pregnancy Test (Beta HCG)', 350, 'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=400&fit=crop', 'Accurate pregnancy detection through blood test.', 'Women\'s Health', 4.6),
                ('Alcohol Liver Damage', 1350, 'https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?w=400&h=400&fit=crop', 'Specialized liver function tests for alcohol-related damage.', 'Liver Health', 4.3),
                ('Male Hormone Panel', 1800, 'https://images.unsplash.com/photo-1612277795421-9bc7706a4a34?w=400&h=400&fit=crop', 'Complete male hormone profile including testosterone.', 'Hormone Tests', 4.5),
                ('Female Hormone Panel', 1900, 'https://images.unsplash.com/photo-1559757175-7cb057fba93c?w=400&h=400&fit=crop', 'Comprehensive female hormone screening for PCOS, menopause.', 'Hormone Tests', 4.4),
                ('Drug Screening Test', 850, 'https://images.unsplash.com/photo-1582719471384-894fbb16e074?w=400&h=400&fit=crop', 'Pre-employment or medical drug screening panel.', 'Toxicology', 4.2),
                ('Arthritis Panel', 1450, 'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=400&fit=crop', 'Tests for rheumatoid arthritis, gout, and joint inflammation.', 'Rheumatology', 4.3),
                ('Eye Health Checkup', 1200, 'https://images.unsplash.com/photo-1559757175-7cb057fba93c?w=400&h=400&fit=crop', 'Comprehensive eye examination with retinal screening.', 'Ophthalmology', 4.4),
                ('Lung Function Test', 950, 'https://images.unsplash.com/photo-1631815588090-d4bfec5b1ccb?w=400&h=400&fit=crop', 'Pulmonary function test for breathing and lung capacity.', 'Pulmonology', 4.2),
                ('Stress Hormone Test', 1150, 'https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?w=400&h=400&fit=crop', 'Cortisol levels to assess stress and adrenal function.', 'Hormone Tests', 4.3)
            ]
            
            cursor.executemany('''
                INSERT INTO lab_tests (name, price, img, description, category, rating)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', lab_tests_data)
            print("✓ Initialized lab tests data successfully!")
            
    except Exception as e:
        print(f"Error initializing lab tests: {e}")
    
    conn.commit()
    conn.close()
    print("Database initialized successfully with essential tables!")

def hash_password(password):
    """Hash password using SHA256"""
    return hashlib.sha256(password.encode()).hexdigest()

def verify_password(password, password_hash):
    """Verify password against hash"""
    return hash_password(password) == password_hash

def generate_otp():
    """Generate 6-digit OTP"""
    return str(random.randint(100000, 999999))

def send_otp_email(to_email, otp):
    """Send OTP via email with HTML design"""
    try:
        subject = "EzyHeal - Your OTP Code"
        html_body = f"""<!DOCTYPE html>
<html><head><meta charset="UTF-8"><style>
body{{font-family:Arial,sans-serif;background-color:#f4f4f4;margin:0;padding:0}}
.container{{max-width:600px;margin:50px auto;background-color:#fff;border-radius:10px;padding:30px;box-shadow:0 2px 10px rgba(0,0,0,0.1)}}
.header{{text-align:center;color:#4CAF50;margin-bottom:30px}}
.otp-box{{background-color:#f8f9fa;border:2px dashed #4CAF50;border-radius:8px;padding:20px;text-align:center;margin:20px 0}}
.otp-code{{font-size:32px;font-weight:bold;color:#4CAF50;letter-spacing:5px;margin:10px 0}}
.message{{color:#555;line-height:1.6;margin:20px 0}}
.warning{{color:#ff6b6b;font-size:14px;margin-top:20px}}
.footer{{text-align:center;color:#888;font-size:12px;margin-top:30px;padding-top:20px;border-top:1px solid #eee}}
</style></head><body>
<div class="container"><div class="header"><h1>EzyHeal</h1><h2>OTP Verification</h2></div>
<div class="message"><p>Hello,</p><p>You have requested a One-Time Password (OTP) for your EzyHeal account.</p></div>
<div class="otp-box"><p style="margin:0;color:#666">Your OTP Code:</p><div class="otp-code">{otp}</div><p style="margin:0;color:#666;font-size:14px">Valid for 5 minutes</p></div>
<div class="message"><p>Please enter this code to complete your verification process.</p><p class="warning">⚠️ Do not share this OTP with anyone.</p></div>
<div class="footer"><p>If you didn't request this OTP, please ignore this email.</p><p>&copy; 2026 EzyHeal. All rights reserved.</p></div>
</div></body></html>"""
        plain_body = f"""EzyHeal - OTP Verification

Your OTP Code: {otp}

This code is valid for 5 minutes.
Please enter this code to complete your verification process.

Do not share this OTP with anyone.

If you didn't request this OTP, please ignore this email."""
        if not EMAIL_ADDRESS or not EMAIL_PASSWORD:
            print(f"[EMAIL-OTP] To: {to_email}, OTP: {otp}")
            return True, None
        msg = MIMEMultipart('alternative')
        msg['From'] = EMAIL_ADDRESS
        msg['To'] = to_email
        msg['Subject'] = subject
        part1 = MIMEText(plain_body, 'plain', 'utf-8')
        part2 = MIMEText(html_body, 'html', 'utf-8')
        msg.attach(part1)
        msg.attach(part2)
        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
        server.starttls()
        server.login(EMAIL_ADDRESS, EMAIL_PASSWORD)
        server.send_message(msg)
        server.quit()
        print(f"[EMAIL-OTP] Successfully sent OTP to {to_email}")
        return True, None
    except Exception as e:
        error_msg = str(e)
        print(f"[EMAIL-OTP] Error: {error_msg}")
        if OTP_DEV_CONSOLE_FALLBACK:
            print(f"[EMAIL-OTP] Fallback OTP for {to_email}: {otp}")
            return True, f"Email send failed; console fallback used: {error_msg}"
        return False, error_msg


def send_email(to_email, subject, body, is_html=False):
    """Send email notification"""
    try:
        if not EMAIL_ADDRESS or not EMAIL_PASSWORD:
            print(f"[EMAIL] To: {to_email}, Subject: {subject}")
            return True, None
        
        msg = MIMEMultipart()
        msg['From'] = EMAIL_ADDRESS
        msg['To'] = to_email
        msg['Subject'] = subject
        
        msg.attach(MIMEText(body, 'html' if is_html else 'plain'))
        
        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
        server.starttls()
        server.login(EMAIL_ADDRESS, EMAIL_PASSWORD)
        server.send_message(msg)
        server.quit()
        return True, None
    except Exception as e:
        error_msg = str(e)
        print(f"Email error: {error_msg}")
        # Console fallback: print the email so developers can see content
        try:
            print("--- EMAIL PREVIEW START ---")
            print(f"To: {to_email}")
            print(f"Subject: {subject}")
            print(body[:4000])
            print("--- EMAIL PREVIEW END ---")
        except Exception:
            pass
        return False, error_msg

def send_appointment_confirmation(user_email, user_name, hospital_name, appointment_date, appointment_time, fee=100.0):
    """Send hospital appointment confirmation email"""
    try:
        subject = "🏥 Hospital Appointment Confirmed - EzyHeal"
        
        html_body = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                    background-color: #f5f5f5;
                    margin: 0;
                    padding: 0;
                }}
                .container {{
                    max-width: 600px;
                    margin: 30px auto;
                    background-color: #ffffff;
                    border-radius: 10px;
                    overflow: hidden;
                    box-shadow: 0 4px 15px rgba(0,0,0,0.1);
                }}
                .header {{
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    padding: 30px;
                    text-align: center;
                }}
                .header h1 {{
                    margin: 0;
                    font-size: 28px;
                }}
                .header p {{
                    margin: 5px 0 0 0;
                    opacity: 0.9;
                }}
                .content {{
                    padding: 30px;
                }}
                .section {{
                    margin: 20px 0;
                }}
                .section-title {{
                    color: #667eea;
                    font-weight: bold;
                    font-size: 16px;
                    margin-bottom: 10px;
                    border-bottom: 2px solid #667eea;
                    padding-bottom: 8px;
                }}
                .appointment-details {{
                    background-color: #f8f9ff;
                    border-left: 4px solid #667eea;
                    padding: 15px;
                    margin: 15px 0;
                    border-radius: 5px;
                }}
                .detail-row {{
                    display: flex;
                    justify-content: space-between;
                    padding: 8px 0;
                    color: #333;
                }}
                .detail-label {{
                    font-weight: 600;
                    color: #555;
                }}
                .detail-value {{
                    color: #667eea;
                    font-weight: bold;
                }}
                .fee-box {{
                    background-color: #fff5e6;
                    border: 2px solid #ffc107;
                    padding: 15px;
                    border-radius: 8px;
                    margin: 15px 0;
                    text-align: center;
                }}
                .fee-label {{
                    color: #666;
                    font-size: 14px;
                    margin-bottom: 5px;
                }}
                .fee-amount {{
                    font-size: 28px;
                    font-weight: bold;
                    color: #ff9800;
                }}
                .instructions {{
                    background-color: #e8f5e9;
                    border-left: 4px solid #4caf50;
                    padding: 15px;
                    margin: 15px 0;
                    border-radius: 5px;
                    font-size: 14px;
                }}
                .instructions h4 {{
                    margin: 0 0 10px 0;
                    color: #2e7d32;
                }}
                .instructions li {{
                    margin: 5px 0;
                    color: #333;
                }}
                .footer {{
                    text-align: center;
                    padding: 20px;
                    border-top: 1px solid #eee;
                    color: #888;
                    font-size: 12px;
                }}
                .button {{
                    display: inline-block;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    padding: 12px 30px;
                    text-decoration: none;
                    border-radius: 5px;
                    margin-top: 10px;
                    font-weight: bold;
                }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>🏥 Appointment Confirmed!</h1>
                    <p>Your hospital appointment has been successfully booked</p>
                </div>
                
                <div class="content">
                    <div class="section">
                        <p>Dear <strong>{user_name}</strong>,</p>
                        <p>Thank you for booking your appointment with EzyHeal. Your appointment has been confirmed and payment received.</p>
                    </div>
                    
                    <div class="section">
                        <div class="section-title">📋 Appointment Details</div>
                        <div class="appointment-details">
                            <div class="detail-row">
                                <span class="detail-label">Hospital:</span>
                                <span class="detail-value">{hospital_name}</span>
                            </div>
                            <div class="detail-row">
                                <span class="detail-label">Date:</span>
                                <span class="detail-value">{appointment_date}</span>
                            </div>
                            <div class="detail-row">
                                <span class="detail-label">Time:</span>
                                <span class="detail-value">{appointment_time}</span>
                            </div>
                        </div>
                    </div>
                    
                    <div class="section">
                        <div class="section-title">💳 Payment Confirmation</div>
                        <div class="fee-box">
                            <div class="fee-label">Appointment Confirmation Fee</div>
                            <div class="fee-amount">₹{fee}</div>
                            <p style="margin: 5px 0 0 0; color: #666; font-size: 13px;">Payment Status: <strong style="color: #4caf50;">Received ✓</strong></p>
                        </div>
                    </div>
                    
                    <div class="section">
                        <div class="instructions">
                            <h4>📌 Important Instructions:</h4>
                            <ul style="margin: 0; padding-left: 20px;">
                                <li>Please arrive 10-15 minutes before your appointment time</li>
                                <li>Carry a valid photo ID and your appointment confirmation</li>
                                <li>In case of emergency, contact the hospital directly</li>
                                <li>To cancel or reschedule, please contact us within 24 hours</li>
                            </ul>
                        </div>
                    </div>
                    
                    <div class="section">
                        <p style="color: #666; font-size: 14px;">If you have any questions, please feel free to contact our support team.</p>
                    </div>
                </div>
                
                <div class="footer">
                    <p>&copy; 2026 EzyHeal - Your Healthcare Partner</p>
                    <p>This is an automated email. Please do not reply to this email.</p>
                </div>
            </div>
        </body>
        </html>
        """
        
        return send_email(user_email, subject, html_body, is_html=True)
    except Exception as e:
        print(f"Error sending appointment confirmation: {e}")
        return False

def send_order_confirmation(customer_email, customer_name, order_id, items, subtotal, delivery_charge, total, payment_method):
    """Send order confirmation email"""
    try:
        subject = "🛒 Order Confirmation - EzyHeal Pharmacy"
        
        # Build items HTML
        items_html = ""
        for item in items:
            quantity = item.get('quantity', 1)
            price = item.get('price', 0)
            item_total = float(price) * int(quantity)
            items_html += f"""
            <tr>
                <td style="padding: 12px; border-bottom: 1px solid #eee;">{item.get('name', 'N/A')}</td>
                <td style="padding: 12px; border-bottom: 1px solid #eee; text-align: center;">₹{price:.2f}</td>
                <td style="padding: 12px; border-bottom: 1px solid #eee; text-align: center;">{quantity}</td>
                <td style="padding: 12px; border-bottom: 1px solid #eee; text-align: right;">₹{item_total:.2f}</td>
            </tr>
            """
        
        # Payment method display
        payment_labels = {
            'credit_card': 'Credit Card',
            'debit_card': 'Debit Card',
            'cash': 'Cash on Delivery'
        }
        payment_label = payment_labels.get(payment_method, payment_method)
        
        html_body = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                    background-color: #f5f5f5;
                    margin: 0;
                    padding: 0;
                }}
                .container {{
                    max-width: 600px;
                    margin: 30px auto;
                    background-color: #ffffff;
                    border-radius: 10px;
                    overflow: hidden;
                    box-shadow: 0 4px 15px rgba(0,0,0,0.1);
                }}
                .header {{
                    background: linear-gradient(135deg, #00d4aa 0%, #00b894 100%);
                    color: white;
                    padding: 30px;
                    text-align: center;
                }}
                .header h1 {{
                    margin: 0;
                    font-size: 28px;
                }}
                .header p {{
                    margin: 5px 0 0 0;
                    opacity: 0.9;
                }}
                .content {{
                    padding: 30px;
                }}
                .section {{
                    margin: 20px 0;
                }}
                .section-title {{
                    color: #00d4aa;
                    font-weight: bold;
                    font-size: 16px;
                    margin-bottom: 10px;
                    border-bottom: 2px solid #00d4aa;
                    padding-bottom: 8px;
                }}
                .order-id {{
                    background-color: #f0fdf9;
                    border-left: 4px solid #00d4aa;
                    padding: 15px;
                    margin: 15px 0;
                    border-radius: 5px;
                }}
                .order-id-value {{
                    font-size: 20px;
                    color: #00b894;
                    font-weight: bold;
                    margin: 10px 0;
                }}
                .detail-row {{
                    display: flex;
                    justify-content: space-between;
                    padding: 8px 0;
                    color: #333;
                }}
                .detail-label {{
                    font-weight: 600;
                    color: #555;
                }}
                .detail-value {{
                    color: #00d4aa;
                    font-weight: bold;
                }}
                .items-table {{
                    width: 100%;
                    border-collapse: collapse;
                    margin: 15px 0;
                }}
                .items-table th {{
                    background-color: #f0fdf9;
                    color: #00b894;
                    padding: 12px;
                    text-align: left;
                    font-weight: bold;
                }}
                .price-section {{
                    background-color: #f9f9f9;
                    padding: 15px;
                    margin: 20px 0;
                    border-radius: 8px;
                }}
                .price-row {{
                    display: flex;
                    justify-content: space-between;
                    padding: 8px 0;
                    color: #333;
                }}
                .price-total {{
                    border-top: 2px solid #00d4aa;
                    padding-top: 10px;
                    font-size: 18px;
                    font-weight: bold;
                    color: #00b894;
                }}
                .footer {{
                    background-color: #f5f5f5;
                    text-align: center;
                    padding: 20px;
                    color: #666;
                    font-size: 12px;
                }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>✓ Order Confirmed!</h1>
                    <p>Thank you for your order</p>
                </div>
                
                <div class="content">
                    <div class="section">
                        <p>Hi <strong>{customer_name}</strong>,</p>
                        <p>Your order has been successfully placed! We're preparing your medicines and will ship them soon.</p>
                    </div>
                    
                    <div class="order-id">
                        <div class="section-title">Order ID</div>
                        <div class="order-id-value">#{order_id}</div>
                    </div>
                    
                    <div class="section">
                        <div class="section-title">Order Items</div>
                        <table class="items-table">
                            <thead>
                                <tr>
                                    <th>Medicine Name</th>
                                    <th>Price</th>
                                    <th>Qty</th>
                                    <th style="text-align: right;">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items_html}
                            </tbody>
                        </table>
                    </div>
                    
                    <div class="price-section">
                        <div class="price-row">
                            <span>Subtotal:</span>
                            <span>₹{subtotal:.2f}</span>
                        </div>
                        <div class="price-row">
                            <span>Delivery Charge:</span>
                            <span>₹{delivery_charge:.2f}</span>
                        </div>
                        <div class="price-row price-total">
                            <span>Total Amount:</span>
                            <span>₹{total:.2f}</span>
                        </div>
                    </div>
                    
                    <div class="section">
                        <div class="detail-row">
                            <span class="detail-label">Payment Method:</span>
                            <span class="detail-value">{payment_label}</span>
                        </div>
                    </div>
                    
                    <div class="section" style="background-color: #f0fdf9; padding: 15px; border-radius: 8px; border-left: 4px solid #00d4aa;">
                        <div class="section-title" style="margin-top: 0;">What's Next?</div>
                        <ul style="margin: 10px 0; padding-left: 20px; color: #333;">
                            <li>Your order will be processed within 2-4 hours</li>
                            <li>You'll receive a shipping notification with tracking details</li>
                            <li>Estimated delivery: 2-3 business days</li>
                        </ul>
                    </div>
                </div>
                
                <div class="footer">
                    <p>&copy; 2026 EzyHeal - Your Healthcare Partner</p>
                    <p>This is an automated email. Please do not reply to this email.</p>
                    <p>Questions? Contact us at support@ezyheal.com</p>
                </div>
            </div>
        </body>
        </html>
        """
        
        return send_email(customer_email, subject, html_body, is_html=True)
    except Exception as e:
        print(f"Error sending order confirmation: {e}")
        return False


# ==================== USER ROUTES ====================

@app.route('/api/users/register', methods=['POST'])
def register():
    """Register a new user (requires email OTP)"""
    try:
        data = request.json
        name = data.get('name')
        email = data.get('email')
        phone = data.get('phone')
        password = data.get('password')
        otp = data.get('otp')
        age = data.get('age')
        gender = data.get('gender')

        # Validate required fields
        if not name:
            return jsonify({'error': 'Name is required'}), 400
        if not email:
            return jsonify({'error': 'Email is required'}), 400
        if not phone:
            return jsonify({'error': 'Phone is required'}), 400
        if not password:
            return jsonify({'error': 'Password is required'}), 400
        if not otp:
            return jsonify({'error': 'Email OTP is required'}), 400

        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()

        # Validate email OTP (must be unverified, unexpired, latest)
        cursor.execute('''
            SELECT id FROM otps 
            WHERE email = ? AND otp = ? AND verified = 0 AND expires_at > datetime('now') AND otp_type = 'email'
            ORDER BY created_at DESC LIMIT 1
        ''', (email, otp))
        otp_record = cursor.fetchone()

        if not otp_record:
            conn.close()
            return jsonify({'error': 'Invalid or expired email OTP'}), 401

        # Create user account
        password_hash = hash_password(password)
        cursor.execute('''
            INSERT INTO users (name, email, phone, password_hash, age, gender, user_type)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (name, email, phone, password_hash, age, gender, 'customer'))

        user_id = cursor.lastrowid

        # Mark OTP as used
        cursor.execute('DELETE FROM otps WHERE id = ?', (otp_record[0],))
        conn.commit()
        conn.close()

        # Send welcome notification
        send_email(email, 'Welcome to EzyHeal', f'Welcome {name}! Your account has been created successfully.')

        return jsonify({
            'message': 'User registered successfully',
            'user_id': user_id,
            'name': name
        }), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Email or phone already exists'}), 409
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/users/login', methods=['POST'])
def login():
    """Login user with email and password only"""
    try:
        data = request.json
        identifier = data.get('identifier') or data.get('email') or data.get('phone')
        password = data.get('password')

        if not identifier:
            return jsonify({'error': 'Email or phone required'}), 400
        if not password:
            return jsonify({'error': 'Password is required'}), 400

        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()

        # Find user by email or phone
        if '@' in identifier:
            cursor.execute('SELECT id, password_hash, name, user_type, email, phone FROM users WHERE email = ?', (identifier,))
        else:
            cursor.execute('SELECT id, password_hash, name, user_type, email, phone FROM users WHERE phone = ?', (identifier,))

        user = cursor.fetchone()

        if not user:
            conn.close()
            return jsonify({'error': 'User not found'}), 404

        if not verify_password(password, user[1]):
            conn.close()
            return jsonify({'error': 'Invalid credentials'}), 401

        conn.close()

        return jsonify({
            'message': 'Login successful',
            'user_id': user[0],
            'name': user[2],
            'user_type': user[3],
            'email': user[4],
            'phone': user[5]
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== EMAIL OTP ROUTES ====================

@app.route('/api/auth/reset-password', methods=['POST'])
def reset_password():
    """Reset user password using verified email OTP"""
    try:
        data = request.json
        identifier = data.get('identifier')  # email
        new_password = data.get('new_password')
        
        if not identifier or not new_password:
            return jsonify({'error': 'Identifier and new password required'}), 400

        if '@' not in identifier:
            return jsonify({'error': 'Email is required for OTP reset.'}), 400
        
        conn = get_db_conn()
        cursor = conn.cursor()
        
        # Check if there's a verified email OTP for this identifier
        cursor.execute('''
            SELECT id FROM otps 
            WHERE email = ? AND verified = 1 AND expires_at > datetime('now') AND otp_type = 'email'
            ORDER BY created_at DESC LIMIT 1
        ''', (identifier,))
        
        otp_record = cursor.fetchone()
        
        if not otp_record:
            conn.close()
            return jsonify({'error': 'No valid verified OTP found. Please verify OTP first.'}), 401
        
        # Find user by email
        cursor.execute('SELECT id, name FROM users WHERE email = ?', (identifier,))
        
        user = cursor.fetchone()
        
        if not user:
            conn.close()
            return jsonify({'error': 'User not found'}), 404
        
        # Update password
        password_hash = hash_password(new_password)
        cursor.execute('UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', 
                      (password_hash, user[0]))
        
        # Clear used OTP
        cursor.execute('DELETE FROM otps WHERE id = ?', (otp_record[0],))
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'message': 'Password reset successfully',
            'user_name': user[1]
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/send-email-otp', methods=['POST'])
def send_email_otp():
    """Send OTP to user's email"""
    try:
        data = request.json
        email = data.get('email')
        
        if not email or '@' not in email:
            return jsonify({'error': 'Invalid email address'}), 400
        
        # Generate OTP
        otp = generate_otp()
        
        # Store OTP in database
        expires_at = datetime.now() + timedelta(minutes=5)

        with get_db_conn() as conn:
            cursor = conn.cursor()
            # Some older DBs may have phone marked NOT NULL; set phone to '' to satisfy legacy schema
            cursor.execute('''
                INSERT INTO otps (phone, email, otp, expires_at, otp_type)
                VALUES ('', ?, ?, ?, 'email')
            ''', (email, otp, expires_at))
            conn.commit()
        
        # Send OTP via email
        success, err = send_otp_email(email, otp)
        if success:
            response_body = {'message': 'OTP sent successfully to your email', 'otp': otp}
            if err:
                response_body['warning'] = err  # surfaces fallback info in dev
            return jsonify(response_body), 200
        else:
            return jsonify({'error': f"Failed to send OTP email: {err or 'Unknown error'}"}), 500
            
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/verify-email-otp', methods=['POST'])
def verify_email_otp():
    """Verify OTP sent to email"""
    try:
        data = request.json
        email = data.get('email')
        otp = data.get('otp')
        
        if not email or not otp:
            return jsonify({'error': 'Email and OTP required'}), 400
        
        with get_db_conn() as conn:
            cursor = conn.cursor()
            # Check if OTP is valid and not expired
            cursor.execute('''
                SELECT id FROM otps 
                WHERE email = ? AND otp = ? AND verified = 0 AND expires_at > datetime('now') AND otp_type = 'email'
                ORDER BY created_at DESC LIMIT 1
            ''', (email, otp))
            otp_record = cursor.fetchone()

            if not otp_record:
                return jsonify({'verified': False, 'error': 'Invalid or expired OTP'}), 401

            # Mark OTP as verified
            cursor.execute('UPDATE otps SET verified = 1 WHERE id = ?', (otp_record[0],))
            conn.commit()

            return jsonify({'verified': True, 'message': 'Email OTP verified successfully'}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/reset-password-email', methods=['POST'])
def reset_password_email():
    """Reset user password using email OTP"""
    try:
        data = request.json
        email = data.get('email')
        new_password = data.get('new_password')
        
        if not email or not new_password:
            return jsonify({'error': 'Email and password required'}), 400
        
        with get_db_conn() as conn:
            cursor = conn.cursor()
            # Check if there's a verified OTP for this email
            cursor.execute('''
                SELECT id FROM otps 
                WHERE email = ? AND verified = 1 AND expires_at > datetime('now') AND otp_type = 'email'
                ORDER BY created_at DESC LIMIT 1
            ''', (email,))
            otp_record = cursor.fetchone()

            if not otp_record:
                return jsonify({'error': 'No valid verified OTP found'}), 401

            # Find user by email and update password
            cursor.execute('SELECT id FROM users WHERE email = ?', (email,))
            user = cursor.fetchone()

            if not user:
                return jsonify({'error': 'User not found'}), 404

            # Update password
            password_hash = hash_password(new_password)
            cursor.execute('UPDATE users SET password_hash = ? WHERE id = ?', (password_hash, user[0]))

            # Clear used OTP
            cursor.execute('DELETE FROM otps WHERE email = ? AND verified = 1', (email,))

            conn.commit()

            return jsonify({'message': 'Password reset successfully via email'}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/send-unified-otp', methods=['POST'])
def send_unified_otp():
    """Send OTP to email only"""
    try:
        data = request.json
        identifier = data.get('identifier')  # email only
        purpose = data.get('purpose', 'general')  # registration, login, forgot_password, general
        
        if not identifier:
            return jsonify({'error': 'Email address required'}), 400
        
        # Generate OTP
        otp = generate_otp()
        
        # Store OTP in database
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        expires_at = datetime.now() + timedelta(minutes=5)
        
        # Email only
        if '@' not in identifier:
            conn.close()
            return jsonify({'error': 'Email OTP only. Provide a valid email address.'}), 400

        cursor.execute('''
            INSERT INTO otps (phone, email, otp, expires_at, otp_type)
            VALUES ('', ?, ?, ?, 'email')
        ''', (identifier, otp, expires_at))
        conn.commit()
        conn.close()
        
        success, err = send_otp_email(identifier, otp)
        if success:
            response_body = {
                'message': f'OTP sent successfully to {identifier}',
                'otp': otp,  # Remove in production
                'type': 'email',
                'expires_in': 300
            }
            if err:
                response_body['warning'] = err
            return jsonify(response_body), 200
        else:
            return jsonify({'error': f"Failed to send OTP email: {err or 'Unknown error'}"}), 500
            
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/verify-unified-otp', methods=['POST'])
def verify_unified_otp():
    """Verify OTP for email only"""
    try:
        data = request.json
        identifier = data.get('identifier')  # email
        otp = data.get('otp')
        
        if not identifier or not otp:
            return jsonify({'error': 'Email and OTP required'}), 400
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        # Email only
        if '@' not in identifier:
            conn.close()
            return jsonify({'verified': False, 'error': 'Email OTP only. Provide a valid email address.'}), 400

        cursor.execute('''
            SELECT id FROM otps 
            WHERE email = ? AND otp = ? AND verified = 0 AND expires_at > datetime('now') AND otp_type = 'email'
            ORDER BY created_at DESC LIMIT 1
        ''', (identifier, otp))
        
        otp_record = cursor.fetchone()
        
        if not otp_record:
            conn.close()
            return jsonify({
                'verified': False,
                'error': 'Invalid or expired OTP'
            }), 401
        
        # Mark OTP as verified
        cursor.execute('UPDATE otps SET verified = 1 WHERE id = ?', (otp_record[0],))
        conn.commit()
        conn.close()
        
        return jsonify({
            'verified': True,
            'message': 'OTP verified successfully',
            'identifier': identifier
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/users/<int:user_id>', methods=['GET'])
def get_user_profile(user_id):
    """Get user profile"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('''
            SELECT id, name, email, phone, age, gender, user_type, created_at
            FROM users WHERE id = ?
        ''', (user_id,))
        user = cursor.fetchone()
        conn.close()
        
        if not user:
            return jsonify({'error': 'User not found'}), 404
        
        return jsonify({
            'id': user[0], 'name': user[1], 'email': user[2], 'phone': user[3],
            'age': user[4], 'gender': user[5], 'user_type': user[6], 'created_at': user[7]
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/users/<int:user_id>', methods=['PUT'])
def update_user_profile(user_id):
    """Update user profile"""
    try:
        data = request.json
        name = data.get('name')
        phone = data.get('phone')
        age = data.get('age')
        gender = data.get('gender')
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('''
            UPDATE users SET name=?, phone=?, age=?, gender=?, updated_at=CURRENT_TIMESTAMP
            WHERE id = ?
        ''', (name or None, phone or None, age or None, gender or None, user_id))
        conn.commit()
        conn.close()
        
        return jsonify({'message': 'Profile updated successfully'}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/users/<int:user_id>/change-password', methods=['POST'])
def change_password(user_id):
    """Change user password"""
    try:
        data = request.json
        old_password = data.get('old_password')
        new_password = data.get('new_password')
        
        if not all([old_password, new_password]):
            return jsonify({'error': 'Old and new password required'}), 400
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('SELECT password_hash FROM users WHERE id = ?', (user_id,))
        result = cursor.fetchone()
        
        if not result or not verify_password(old_password, result[0]):
            conn.close()
            return jsonify({'error': 'Invalid old password'}), 401
        
        new_hash = hash_password(new_password)
        cursor.execute('UPDATE users SET password_hash = ? WHERE id = ?', (new_hash, user_id))
        conn.commit()
        conn.close()
        
        return jsonify({'message': 'Password changed successfully'}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== MEDICINES ROUTES ====================

@app.route('/api/medicines', methods=['GET'])
def get_medicines():
    """Get medicines with search and filter"""
    try:
        category = request.args.get('category')
        search = request.args.get('search')
        min_price = request.args.get('min_price', type=float)
        max_price = request.args.get('max_price', type=float)
        min_rating = request.args.get('min_rating', type=float)
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        query = 'SELECT id, name, price, img, description, rating, stock_quantity, category, requires_prescription FROM medicines WHERE 1=1'
        params = []
        
        if category:
            query += ' AND category = ?'
            params.append(category)
        if search:
            query += ' AND name LIKE ?'
            params.append(f'%{search}%')
        if min_price:
            query += ' AND price >= ?'
            params.append(min_price)
        if max_price:
            query += ' AND price <= ?'
            params.append(max_price)
        if min_rating:
            query += ' AND rating >= ?'
            params.append(min_rating)
        
        cursor.execute(query, params)
        
        medicines = []
        for row in cursor.fetchall():
            medicines.append({
                'id': row[0], 'name': row[1], 'price': row[2], 'img': row[3],
                'description': row[4], 'rating': row[5], 'stock_quantity': row[6],
                'category': row[7], 'requires_prescription': row[8]
            })
        
        conn.close()
        return jsonify({'medicines': medicines}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/medicines', methods=['POST'])
def add_medicine():
    """Add a new medicine (admin) with optional image upload"""
    try:
        import base64
        from werkzeug.utils import secure_filename
        
        # Create uploads directory if it doesn't exist
        uploads_dir = 'static/uploads'
        os.makedirs(uploads_dir, exist_ok=True)
        
        # Check if this is FormData (file upload) or JSON
        if request.files or (request.content_type and 'multipart' in request.content_type):
            # FormData request with possible image upload
            name = request.form.get('name')
            price = float(request.form.get('price'))
            description = request.form.get('description')
            usage = request.form.get('usage', '')
            side_effects = request.form.get('side_effects', '')
            category = request.form.get('category')
            requires_prescription = int(request.form.get('requires_prescription', 0))
            stock_quantity = int(request.form.get('stock_quantity'))
            rating = float(request.form.get('rating', 4.0))
            
            # Handle image file if provided
            img = 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=400&fit=crop'
            if 'image' in request.files:
                image_file = request.files['image']
                if image_file and image_file.filename:
                    # Validate file type
                    allowed_extensions = {'jpg', 'jpeg', 'png', 'webp'}
                    file_ext = image_file.filename.rsplit('.', 1)[1].lower() if '.' in image_file.filename else ''
                    
                    if file_ext in allowed_extensions:
                        # Save file or convert to Base64
                        try:
                            # Read file as bytes
                            image_data = image_file.read()
                            
                            # Convert to Base64
                            img_base64 = base64.b64encode(image_data).decode('utf-8')
                            mime_type = f'image/{file_ext}' if file_ext != 'jpg' else 'image/jpeg'
                            img = f'data:{mime_type};base64,{img_base64}'
                        except Exception as e:
                            return jsonify({'error': f'Error processing image: {str(e)}'}), 400
        else:
            # JSON request
            data = request.get_json()
            name = data.get('name')
            price = float(data.get('price'))
            description = data.get('description')
            usage = data.get('usage', '')
            side_effects = data.get('side_effects', '')
            category = data.get('category')
            requires_prescription = data.get('requires_prescription', 0)
            stock_quantity = int(data.get('stock_quantity'))
            img = data.get('img', 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=400&fit=crop')
            rating = float(data.get('rating', 4.0))
        
        # Validate required fields
        required_fields = {'name': name, 'price': price, 'description': description, 
                          'category': category, 'stock_quantity': stock_quantity}
        for field, value in required_fields.items():
            if not value:
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        # Check if medicine already exists
        cursor.execute('SELECT id FROM medicines WHERE name = ?', (name,))
        if cursor.fetchone():
            conn.close()
            return jsonify({'error': 'Medicine with this name already exists'}), 400
        
        # Insert new medicine
        cursor.execute('''
            INSERT INTO medicines (name, price, description, usage, side_effects, category, 
                                   requires_prescription, stock_quantity, img, rating)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (name, price, description, usage, side_effects, category, requires_prescription, 
              stock_quantity, img, rating))
        
        conn.commit()
        medicine_id = cursor.lastrowid
        conn.close()
        
        return jsonify({
            'message': 'Medicine added successfully',
            'id': medicine_id,
            'medicine': {
                'id': medicine_id,
                'name': name,
                'price': price,
                'description': description,
                'category': category,
                'stock_quantity': stock_quantity,
                'img': img
            }
        }), 201
    except ValueError as e:
        return jsonify({'error': f'Invalid data format: {str(e)}'}), 400
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/medicines/<int:medicine_id>', methods=['GET'])
def get_medicine(medicine_id):
    """Get medicine details"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('''
            SELECT id, name, price, img, description, usage, side_effects, stock_quantity, rating, category, requires_prescription
            FROM medicines WHERE id = ?
        ''', (medicine_id,))
        
        medicine = cursor.fetchone()
        conn.close()
        
        if not medicine:
            return jsonify({'error': 'Medicine not found'}), 404
        
        return jsonify({
            'id': medicine[0], 'name': medicine[1], 'price': medicine[2], 'img': medicine[3],
            'description': medicine[4], 'usage': medicine[5], 'side_effects': medicine[6],
            'stock_quantity': medicine[7], 'rating': medicine[8], 'category': medicine[9],
            'requires_prescription': medicine[10]
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/medicines/<int:medicine_id>', methods=['PUT'])
def update_medicine(medicine_id):
    """Update a medicine (admin)"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        # Check if medicine exists
        cursor.execute('SELECT id FROM medicines WHERE id = ?', (medicine_id,))
        if not cursor.fetchone():
            conn.close()
            return jsonify({'error': 'Medicine not found'}), 404
        
        # Handle both JSON and form data
        if request.content_type and 'application/json' in request.content_type:
            data = request.json
        else:
            data = request.form.to_dict()
        
        # Build update query dynamically
        update_fields = []
        params = []
        
        if 'name' in data:
            update_fields.append('name = ?')
            params.append(data['name'])
        if 'price' in data:
            update_fields.append('price = ?')
            params.append(float(data['price']))
        if 'description' in data:
            update_fields.append('description = ?')
            params.append(data['description'])
        if 'usage' in data:
            update_fields.append('usage = ?')
            params.append(data['usage'])
        if 'side_effects' in data:
            update_fields.append('side_effects = ?')
            params.append(data['side_effects'])
        if 'stock_quantity' in data:
            update_fields.append('stock_quantity = ?')
            params.append(int(data['stock_quantity']))
        if 'rating' in data:
            update_fields.append('rating = ?')
            params.append(float(data['rating']))
        if 'category' in data:
            update_fields.append('category = ?')
            params.append(data['category'])
        if 'requires_prescription' in data:
            update_fields.append('requires_prescription = ?')
            params.append(1 if str(data['requires_prescription']).lower() in ['true', '1', 'yes'] else 0)
        
        # Handle image upload
        if 'image' in request.files:
            file = request.files['image']
            if file and file.filename:
                filename = secure_filename(file.filename)
                unique_filename = f"{medicine_id}_{filename}"
                filepath = os.path.join(UPLOAD_FOLDER, unique_filename)
                file.save(filepath)
                update_fields.append('img = ?')
                params.append(f'/uploads/{unique_filename}')
        
        if update_fields:
            params.append(medicine_id)
            query = f"UPDATE medicines SET {', '.join(update_fields)} WHERE id = ?"
            cursor.execute(query, params)
            conn.commit()
        
        conn.close()
        return jsonify({'message': 'Medicine updated successfully', 'id': medicine_id}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/medicines/<int:medicine_id>', methods=['DELETE'])
def delete_medicine(medicine_id):
    """Delete a medicine (admin)"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        # Check if medicine exists
        cursor.execute('SELECT id, name FROM medicines WHERE id = ?', (medicine_id,))
        medicine = cursor.fetchone()
        if not medicine:
            conn.close()
            return jsonify({'error': 'Medicine not found'}), 404
        
        cursor.execute('DELETE FROM medicines WHERE id = ?', (medicine_id,))
        conn.commit()
        conn.close()
        
        return jsonify({'message': f'Medicine "{medicine[1]}" deleted successfully', 'id': medicine_id}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== LAB TESTS ROUTES ====================

@app.route('/api/lab-tests', methods=['GET'])
def get_lab_tests():
    """Get lab tests with search and filter"""
    try:
        category = request.args.get('category')
        search = request.args.get('search')
        min_price = request.args.get('min_price', type=float)
        max_price = request.args.get('max_price', type=float)
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        query = 'SELECT id, name, price, img, description, rating FROM lab_tests WHERE 1=1'
        params = []
        
        if category:
            query += ' AND category = ?'
            params.append(category)
        if search:
            query += ' AND name LIKE ?'
            params.append(f'%{search}%')
        if min_price:
            query += ' AND price >= ?'
            params.append(min_price)
        if max_price:
            query += ' AND price <= ?'
            params.append(max_price)
        
        cursor.execute(query, params)
        
        tests = []
        for row in cursor.fetchall():
            tests.append({
                'id': row[0], 'name': row[1], 'price': row[2], 'img': row[3],
                'description': row[4], 'rating': row[5]
            })
        
        conn.close()
        return jsonify({'lab_tests': tests}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/labs', methods=['GET'])
def get_labs():
    """Get all labs"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        cursor.execute('SELECT id, name, address, phone, email FROM labs ORDER BY name')
        
        labs = []
        for row in cursor.fetchall():
            labs.append({
                'id': row[0],
                'name': row[1],
                'address': row[2],
                'phone': row[3],
                'email': row[4]
            })
        
        conn.close()
        return jsonify({'labs': labs}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== ADMIN ROUTES ====================

@app.route('/api/admin/dashboard', methods=['GET'])
def admin_dashboard():
    """Get admin dashboard stats"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        cursor.execute('SELECT COUNT(*) FROM users')
        total_users = cursor.fetchone()[0]
        
        cursor.execute('SELECT COUNT(*) FROM appointments')
        total_appointments = cursor.fetchone()[0]
        
        cursor.execute('SELECT SUM(confirmation_fee) FROM appointments WHERE payment_status = "completed"')
        total_revenue = cursor.fetchone()[0] or 0
        
        cursor.execute('SELECT COUNT(*) FROM medicines WHERE stock_quantity < 20')
        low_stock = cursor.fetchone()[0]
        
        cursor.execute('SELECT COUNT(*) FROM medicines')
        total_medicines = cursor.fetchone()[0]
        
        cursor.execute('SELECT COUNT(*) FROM lab_tests')
        total_tests = cursor.fetchone()[0]
        
        conn.close()
        
        return jsonify({
            'total_users': total_users,
            'total_appointments': total_appointments,
            'total_revenue': total_revenue,
            'low_stock_items': low_stock,
            'total_medicines': total_medicines,
            'total_tests': total_tests
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/cleanup-appointments', methods=['POST'])
def manual_cleanup_appointments():
    """Manually trigger cleanup of appointments older than 2 days"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        # Calculate date 2 days ago
        cutoff_date = (datetime.now() - timedelta(days=2)).strftime('%Y-%m-%d')
        
        # Delete old hospital appointments
        cursor.execute('''
            DELETE FROM appointments 
            WHERE appointment_date < ? AND hospital_id IS NOT NULL
        ''', (cutoff_date,))
        deleted_hospital = cursor.rowcount
        
        # Delete old lab test bookings if table exists
        try:
            cursor.execute('''
                DELETE FROM lab_test_bookings 
                WHERE booking_date < ?
            ''', (cutoff_date,))
            deleted_lab = cursor.rowcount
        except:
            deleted_lab = 0
        
        conn.commit()
        conn.close()
        
        return jsonify({
            'message': 'Cleanup completed',
            'deleted_appointments': deleted_hospital,
            'deleted_lab_bookings': deleted_lab,
            'cutoff_date': cutoff_date
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/users', methods=['GET'])
def get_all_users():
    """Get all users (admin)"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('''
            SELECT id, name, email, phone, user_type, created_at FROM users
        ''')
        
        users = []
        for row in cursor.fetchall():
            users.append({
                'id': row[0], 'name': row[1], 'email': row[2], 'phone': row[3],
                'user_type': row[4], 'created_at': row[5]
            })
        
        conn.close()
        return jsonify({'users': users}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/appointments', methods=['GET'])
def admin_get_appointments():
    """Get all appointments (admin)"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        # Get all appointments with hospital_id (hospital appointments)
        cursor.execute('''
            SELECT id, user_id, appointment_date, appointment_time, status, payment_status, created_at, hospital_id
            FROM appointments 
            WHERE hospital_id IS NOT NULL
            ORDER BY created_at DESC
            LIMIT 100
        ''')
        
        appointments = []
        for row in cursor.fetchall():
            appointments.append({
                'id': row[0], 
                'user_id': row[1], 
                'user_name': f'User {row[1]}',  # Simple user name
                'appointment_date': row[2], 
                'appointment_time': row[3], 
                'status': row[4], 
                'payment_status': row[5], 
                'created_at': row[6],
                'hospital_id': row[7]
            })
        
        conn.close()
        return jsonify({'appointments': appointments}), 200
    except Exception as e:
        import traceback
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500


@app.route('/api/admin/lab-tests', methods=['GET'])
def admin_get_lab_tests():
    """Get all lab test bookings (admin)"""
    try:
        conn = get_db_conn()
        cursor = conn.cursor()

        cursor.execute('''
            SELECT a.id, a.user_id, u.name, u.email, u.phone, a.appointment_date, a.appointment_time,
                   a.status, a.payment_status, a.created_at, l.name, t.name
            FROM appointments a
            LEFT JOIN users u ON a.user_id = u.id
            LEFT JOIN labs l ON a.lab_id = l.id
            LEFT JOIN lab_tests t ON a.test_id = t.id
            WHERE a.lab_id IS NOT NULL
            ORDER BY a.created_at DESC
            LIMIT 200
        ''')

        lab_tests = []
        for row in cursor.fetchall():
            lab_tests.append({
                'id': row[0],
                'user_id': row[1],
                'user_name': row[2] or f'User {row[1]}',
                'user_email': row[3] or '',
                'user_email': row[3] or '',
                'user_phone': row[4] or '',
                'appointment_date': row[5],
                'appointment_time': row[6],
                'status': row[7],
                'payment_status': row[8],
                'created_at': row[9],
                'lab_name': row[10] or 'N/A',
                'test_name': row[11] or 'N/A'
            })

        conn.close()
        return jsonify({'lab_tests': lab_tests}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/admin/lab-tests-catalog', methods=['GET'])
def admin_get_lab_tests_catalog():
    """Get all lab tests from catalog (admin)"""
    try:
        conn = get_db_conn()
        cursor = conn.cursor()

        cursor.execute('''
            SELECT id, name, price, description, category, rating, stock_quantity, created_at
            FROM lab_tests
            ORDER BY created_at DESC
        ''')

        tests = []
        for row in cursor.fetchall():
            tests.append({
                'id': row[0],
                'name': row[1],
                'price': row[2],
                'description': row[3],
                'category': row[4],
                'rating': row[5],
                'stock_quantity': row[6],
                'created_at': row[7]
            })

        conn.close()
        return jsonify({'lab_tests': tests}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/test', methods=['GET'])
def test_route():
    """Test route"""
    print("DEBUG: Test route called!")
    return jsonify({'message': 'Test route works'}), 200

@app.route('/api/admin/orders/all', methods=['GET'])
def admin_get_all_orders():
    """Get all orders (admin)"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('''
            SELECT o.id, o.user_id, u.name, o.items, o.subtotal, o.delivery_charge, o.total, o.status, 
                   o.payment_method, o.payment_status, o.shipping_address,
                   o.customer_name, o.customer_email, o.customer_phone, o.created_at
            FROM orders o
            LEFT JOIN users u ON o.user_id = u.id
            ORDER BY o.created_at DESC
        ''')
        
        orders = []
        import json
        for row in cursor.fetchall():
            try:
                items = json.loads(row[3]) if row[3] else []
            except:
                items = []
            
            orders.append({
                'id': row[0],
                'user_id': row[1],
                'user_name': row[2] or row[12] or 'N/A',
                'items': items,
                'subtotal': row[4],
                'delivery_charge': row[5],
                'total': row[6],
                'final_amount': row[6],
                'status': row[7],
                'payment_method': row[8],
                'payment_status': row[9],
                'shipping_address': row[10],
                'customer_name': row[11],
                'customer_email': row[12],
                'customer_phone': row[13],
                'created_at': row[14],
                'order_date': row[14]
            })
        
        conn.close()
        return jsonify({'orders': orders}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== HOSPITAL APPOINTMENTS ROUTES ====================

@app.route('/api/hospitals', methods=['GET'])
def get_hospitals():
    """Get list of all hospitals"""
    try:
        hospitals_list = []
        for key, hospital in HOSPITALS.items():
            hospitals_list.append({
                'id': key,
                'name': hospital['name'],
                'address': hospital['address'],
                'phone': hospital['phone']
            })
        return jsonify({'hospitals': hospitals_list}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/hospital-appointments/available-slots', methods=['GET'])
def get_available_slots():
    """Get available appointment slots for a hospital on a specific date"""
    try:
        hospital_id = request.args.get('hospital_id')
        date = request.args.get('date')

        if not hospital_id or not date:
            return jsonify({'error': 'hospital_id and date are required'}), 400

        if hospital_id not in HOSPITALS:
            return jsonify({'error': 'Invalid hospital ID'}), 400

        conn = get_db_conn()
        cursor = conn.cursor()

        # Validate date is not in the past
        try:
            requested_date = datetime.strptime(date, '%Y-%m-%d').date()
            if requested_date < datetime.utcnow().date():
                conn.close()
                return jsonify({'slots': [], 'message': 'Cannot view past dates'}), 200
        except Exception:
            # if date parsing fails, continue and let DB handle (or return empty)
            pass

        try:
            cursor.execute('''
                SELECT appointment_time FROM appointments 
                WHERE hospital_id = ? AND DATE(appointment_date) = ? AND status != 'cancelled'
            ''', (hospital_id, date))

            booked_times = [row[0] for row in cursor.fetchall()]
        except Exception as db_error:
            print(f"Database query error: {db_error}")
            booked_times = []
        finally:
            conn.close()

        slots = []
        for time_slot in HOSPITAL_TIME_SLOTS:
            slots.append({
                'time': time_slot,
                'booked': time_slot in booked_times
            })

        return jsonify({'slots': slots}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/hospital-appointments/book', methods=['POST'])
def book_hospital_appointment():
    """Book a hospital appointment with payment confirmation"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        hospital_id = data.get('hospital_id')
        appointment_date = data.get('appointment_date')
        appointment_time = data.get('appointment_time')
        payment_confirmed = data.get('payment_confirmed', False)
        
        # Validate required fields
        if not all([user_id, hospital_id, appointment_date, appointment_time]):
            return jsonify({'error': 'Missing required fields'}), 400

        if hospital_id not in HOSPITALS:
            return jsonify({'error': 'Invalid hospital ID'}), 400

        if appointment_time not in HOSPITAL_TIME_SLOTS:
            return jsonify({'error': 'Invalid time slot'}), 400
        
        # Check if user is logged in and exists
        conn = get_db_conn()
        cursor = conn.cursor()
        
        cursor.execute('SELECT email, name FROM users WHERE id = ?', (user_id,))
        user_result = cursor.fetchone()
        
        if not user_result:
            conn.close()
            return jsonify({'error': 'User not found. Please log in.'}), 401
        
        user_email, user_name = user_result
        
        # Check if payment is confirmed
        if not payment_confirmed:
            conn.close()
            return jsonify({
                'error': 'Payment confirmation required',
                'requires_payment': True,
                'fee': 100.0,
                'currency': 'INR'
            }), 402

        # Check if slot is already booked
        cursor.execute('''
            SELECT id FROM appointments 
            WHERE hospital_id = ? AND DATE(appointment_date) = ? 
            AND appointment_time = ? AND status != 'cancelled'
        ''', (hospital_id, appointment_date, appointment_time))

        if cursor.fetchone():
            conn.close()
            return jsonify({'error': 'This time slot is already booked'}), 400

        # Book the appointment with payment details
        cursor.execute('''
            INSERT INTO appointments (user_id, hospital_id, appointment_date, appointment_time, status, 
                                     confirmation_fee, payment_status)
            VALUES (?, ?, ?, ?, 'scheduled', 100.0, 'paid')
        ''', (user_id, hospital_id, f"{appointment_date} {appointment_time}", appointment_time))

        appointment_id = cursor.lastrowid
        conn.commit()
        conn.close()
        
        # Send confirmation email
        hospital_name = HOSPITALS[hospital_id]['name']
        email_result = send_appointment_confirmation(
            user_email,
            user_name,
            hospital_name,
            appointment_date,
            appointment_time,
            fee=100.0
        )

        # send_appointment_confirmation returns (success, error_msg) for debugging
        if isinstance(email_result, tuple):
            email_sent, email_error = email_result
        else:
            email_sent = bool(email_result)
            email_error = None

        return jsonify({
            'success': True,
            'appointment_id': appointment_id,
            'hospital': HOSPITALS[hospital_id],
            'appointment_date': appointment_date,
            'appointment_time': appointment_time,
            'confirmation_fee': 100.0,
            'payment_status': 'paid',
            'email_sent': email_sent,
            'email_error': email_error,
            'message': 'Appointment booked successfully! Confirmation email status returned.'
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/hospital-appointments/<int:user_id>', methods=['GET'])
def get_user_hospital_appointments(user_id):
    """Get hospital appointments for a user"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()

        cursor.execute('''
            SELECT id, hospital_id, appointment_date, appointment_time, status, created_at
            FROM appointments 
            WHERE user_id = ? AND hospital_id IS NOT NULL
            ORDER BY appointment_date DESC
        ''', (user_id,))

        appointments = []
        for row in cursor.fetchall():
            hospital_id = row[1]
            hospital_info = HOSPITALS.get(hospital_id, {})
            appointments.append({
                'id': row[0],
                'hospital_id': hospital_id,
                'hospital_name': hospital_info.get('name', 'Unknown Hospital'),
                'hospital_address': hospital_info.get('address', ''),
                'hospital_phone': hospital_info.get('phone', ''),
                'appointment_date': row[2],
                'appointment_time': row[3],
                'status': row[4],
                'created_at': row[5]
            })

        conn.close()
        return jsonify({'appointments': appointments}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/hospital-appointments/<int:appointment_id>/cancel', methods=['POST'])
def cancel_hospital_appointment(appointment_id):
    """Cancel a hospital appointment"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')

        if not user_id:
            return jsonify({'error': 'User ID is required'}), 400

        conn = get_db_conn()
        cursor = conn.cursor()

        cursor.execute('''
            SELECT id FROM appointments WHERE id = ? AND user_id = ? AND hospital_id IS NOT NULL
        ''', (appointment_id, user_id))

        if not cursor.fetchone():
            conn.close()
            return jsonify({'error': 'Appointment not found'}), 404

        cursor.execute('''
            UPDATE appointments SET status = 'cancelled' WHERE id = ?
        ''', (appointment_id,))

        conn.commit()
        conn.close()

        return jsonify({
            'success': True,
            'message': 'Appointment cancelled successfully'
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/hospital-appointments/book-with-payment', methods=['POST'])
def book_hospital_appointment_with_payment():
    """Book hospital appointment with payment processing"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        hospital_id = data.get('hospital_id')
        appointment_date = data.get('appointment_date')
        appointment_time = data.get('appointment_time')
        payment_method = data.get('payment_method')
        patient_name = data.get('patient_name')
        patient_email = data.get('patient_email')
        patient_phone = data.get('patient_phone')
        confirmation_fee = data.get('confirmation_fee', 100)

        # Validate required fields
        if not all([user_id, hospital_id, appointment_date, appointment_time, 
                    payment_method, patient_name, patient_email, patient_phone]):
            return jsonify({'error': 'Missing required fields'}), 400

        # Hospital data
        HOSPITALS = {
            'civil-hospital': {
                'name': 'Civil Hospital Ahmedabad',
                'address': 'Ellis Bridge, Ahmedabad, Gujarat',
                'phone': '+91-79-2754-5454'
            },
            'sgh': {
                'name': 'Smt. Sarojini Devi Charitable Hospital',
                'address': 'Opp. Lal Darwaza, Ahmedabad, Gujarat',
                'phone': '+91-79-2156-2156'
            },
            'ggh': {
                'name': 'GCS Medical College Hospital',
                'address': 'Chandkheda, Ahmedabad, Gujarat',
                'phone': '+91-79-2889-8989'
            },
            'sbh': {
                'name': 'Safdarjung Hospital Branch',
                'address': 'Mithakhali Six Roads, Ahmedabad, Gujarat',
                'phone': '+91-79-2656-5656'
            }
        }

        if hospital_id not in HOSPITALS:
            return jsonify({'error': 'Invalid hospital ID'}), 400

        TIME_SLOTS = ['09:00 AM', '10:30 AM', '02:00 PM', '04:00 PM']
        if appointment_time not in TIME_SLOTS:
            return jsonify({'error': 'Invalid time slot'}), 400

        # Validate payment method
        valid_payment_methods = ['credit_card', 'debit_card', 'bank_transfer', 'upi']
        if payment_method not in valid_payment_methods:
            return jsonify({'error': 'Invalid payment method'}), 400

        conn = get_db_conn()
        cursor = conn.cursor()

        # Check if slot is available
        cursor.execute('''
            SELECT id FROM appointments 
            WHERE hospital_id = ? AND DATE(appointment_date) = ? 
            AND appointment_time = ? AND status != 'cancelled'
        ''', (hospital_id, appointment_date, appointment_time))

        if cursor.fetchone():
            conn.close()
            return jsonify({'error': 'This time slot is already booked'}), 400

        # Process payment (simulated)
        payment_id = f"PAY_{user_id}_{appointment_date.replace('-', '')}_{appointment_time.replace(':', '').replace(' ', '')}"
        
        # Create appointment with payment status
        cursor.execute('''
            INSERT INTO appointments 
            (user_id, hospital_id, appointment_date, appointment_time, status, payment_status, payment_id)
            VALUES (?, ?, ?, ?, 'scheduled', 'paid', ?)
        ''', (user_id, hospital_id, f"{appointment_date} {appointment_time}", 
              appointment_time, 'scheduled', 'paid', payment_id))

        appointment_id = cursor.lastrowid

        # Record payment in payment history
        cursor.execute('''
            INSERT INTO payment_history 
            (user_id, order_id, amount, payment_method, transaction_id, status, order_type, payment_status, customer_email, customer_phone)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (user_id, appointment_id, confirmation_fee, 
              payment_method, payment_id, 'completed', 'appointment', 'paid', patient_email, patient_phone))

        conn.commit()
        conn.close()

        # Send confirmation email (best-effort)
        try:
            email_result = send_appointment_confirmation(
                patient_email,
                patient_name,
                HOSPITALS[hospital_id]['name'],
                appointment_date,
                appointment_time,
                fee=confirmation_fee
            )
            if isinstance(email_result, tuple):
                email_sent, email_error = email_result
            else:
                email_sent = bool(email_result)
                email_error = None
        except Exception as e:
            email_sent = False
            email_error = str(e)

        return jsonify({
            'success': True,
            'appointment_id': appointment_id,
            'hospital': HOSPITALS[hospital_id],
            'appointment_date': appointment_date,
            'appointment_time': appointment_time,
            'confirmation_fee': confirmation_fee,
            'payment_id': payment_id,
            'patient_name': patient_name,
            'patient_email': patient_email,
            'payment_status': 'paid',
            'email_sent': email_sent,
            'email_error': email_error,
            'message': 'Appointment booked and payment processed successfully!'
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== GEMINI AI ROUTES ====================

@app.route('/api/ai/symptom-analyzer', methods=['POST'])
def symptom_analyzer():
    """Analyze symptoms and suggest medicines using Gemini AI"""
    try:
        if not GEMINI_ENABLED:
            return jsonify({'error': 'AI service is not configured. Please set GEMINI_API_KEY environment variable.'}), 503
        
        data = request.json
        symptoms = data.get('symptoms', '').strip()
        age = data.get('age')
        gender = data.get('gender')
        medical_history = data.get('medical_history', '')
        language = data.get('language', 'English').strip()
        
        # Map language codes to full names
        language_map = {
            'en': 'English',
            'hi': 'Hindi (हिन्दी)',
            'gu': 'Gujarati (ગુજરાતી)',
            'mr': 'Marathi (मराठी)',
            'ta': 'Tamil (தமிழ்)',
            'te': 'Telugu (తెలుగు)',
            'kn': 'Kannada (ಕನ್ನಡ)',
            'bn': 'Bengali (বাংলা)',
            'pa': 'Punjabi (ਪੰਜਾਬੀ)',
            'ml': 'Malayalam (മലയാളം)'
        }
        language = language_map.get(language.lower(), language)
        
        if not symptoms:
            return jsonify({'error': 'Please describe your symptoms'}), 400
        
        # Build the prompt for Gemini
        prompt = f"""You are a helpful health advisor AI. A user is describing their symptoms and seeking guidance.

IMPORTANT: Your role is to provide general health information and suggestions. This is NOT a medical diagnosis. 
Always encourage users to consult with a healthcare professional for proper diagnosis and treatment.

LANGUAGE INSTRUCTION: Please respond ENTIRELY in {language}. All text, headers, and bullet points should be in {language}.

User Information:
- Symptoms: {symptoms}
- Age: {age if age else 'Not specified'}
- Gender: {gender if gender else 'Not specified'}
- Medical History: {medical_history if medical_history else 'None provided'}

Please provide:
1. **Understanding of Symptoms**: Brief explanation of what these symptoms might suggest (general knowledge)
2. **Possible Home Care Steps**: Safe home remedies and self-care measures
3. **Recommended Medicines (General)**: Common over-the-counter medicines that might help (mention these need actual doctor approval)
4. **When to Seek Medical Help**: Red flags that require immediate professional attention
5. **Prevention Tips**: How to prevent similar symptoms in the future
6. **Lifestyle Recommendations**: Diet, exercise, and lifestyle changes

Format your response in clear sections with bullet points. Always remind the user to consult a doctor before taking any medication.
Include a disclaimer that this is not a medical diagnosis.
Remember: Respond completely in {language}."""

        # Call Gemini API
        response = GEMINI_MODEL.generate_content(prompt)
        ai_response = response.text
        
        return jsonify({
            'success': True,
            'analysis': ai_response,
            'symptoms_input': symptoms,
            'disclaimer': 'This is general health information and NOT a medical diagnosis. Please consult a healthcare professional for proper diagnosis and treatment.'
        }), 200
        
    except Exception as e:
        print(f"Symptom analyzer error: {str(e)}")
        return jsonify({'error': f'AI analysis failed: {str(e)}'}), 500

@app.route('/api/ai/health-qa', methods=['POST'])
def health_qa():
    """Answer health-related questions using Gemini AI"""
    try:
        if not GEMINI_ENABLED:
            return jsonify({'error': 'AI service is not configured. Please set GEMINI_API_KEY environment variable.'}), 503
        
        data = request.json
        question = data.get('question', '').strip()
        language = data.get('language', 'English').strip()
        
        # Map language codes to full names
        language_map = {
            'en': 'English',
            'hi': 'Hindi (हिन्दी)',
            'gu': 'Gujarati (ગુજરાતી)',
            'mr': 'Marathi (मराठी)',
            'ta': 'Tamil (தமிழ்)',
            'te': 'Telugu (తెలుగు)',
            'kn': 'Kannada (ಕನ್ನಡ)',
            'bn': 'Bengali (বাংলা)',
            'pa': 'Punjabi (ਪੰਜਾਬੀ)',
            'ml': 'Malayalam (മലയാളം)'
        }
        language = language_map.get(language.lower(), language)
        
        if not question:
            return jsonify({'error': 'Please ask a health-related question'}), 400
        
        # Build the prompt for Gemini
        prompt = f"""You are a knowledgeable health information assistant. A user is asking a health-related question.

IMPORTANT DISCLAIMER: You provide general health information only. This is NOT medical advice or diagnosis.
Always encourage users to consult healthcare professionals for medical concerns.

LANGUAGE INSTRUCTION: Please respond ENTIRELY in {language}. All text, headers, and bullet points should be in {language}.

User Question: {question}

Please provide:
1. **Clear Answer**: Comprehensive but easy-to-understand answer to their question
2. **Key Points**: Important facts related to the question (3-5 bullet points)
3. **When to Consult a Doctor**: Signs that indicate they should see a healthcare professional
4. **Related Information**: Any additional helpful information
5. **Credible Sources**: Types of sources where they can find more information

Use simple language and avoid medical jargon where possible. Always end with a reminder to consult a healthcare professional for specific medical advice.
Remember: Respond completely in {language}."""

        # Call Gemini API via helper
        text, err = call_gemini(prompt)
        if err:
            return jsonify({'error': f'AI model error: {err}'}), 503

        return jsonify({
            'success': True,
            'answer': text,
            'question': question,
            'disclaimer': 'This is general health information. For medical advice, diagnosis, or treatment, please consult a qualified healthcare professional.'
        }), 200
    except Exception as e:
        print(f"Health Q&A error: {str(e)}")
        return jsonify({'error': f'Failed to answer question: {str(e)}'}), 500

@app.route('/api/ai/medicine-info', methods=['POST'])
def medicine_info():
    """Get detailed information about a specific medicine using Gemini AI"""
    try:
        if not GEMINI_ENABLED:
            return jsonify({'error': 'AI service is not configured. Please set GEMINI_API_KEY environment variable.'}), 503
        
        data = request.json
        medicine_name = data.get('medicine_name', '').strip()
        language = data.get('language', 'English').strip()
        
        # Map language codes to full names
        language_map = {
            'en': 'English',
            'hi': 'Hindi (हिन्दी)',
            'gu': 'Gujarati (ગુજરાતી)',
            'mr': 'Marathi (मराठी)',
            'ta': 'Tamil (தமிழ்)',
            'te': 'Telugu (తెలుగు)',
            'kn': 'Kannada (ಕನ್ನಡ)',
            'bn': 'Bengali (বাংলা)',
            'pa': 'Punjabi (ਪੰਜਾਬੀ)',
            'ml': 'Malayalam (മലയാളം)'
        }
        language = language_map.get(language.lower(), language)
        
        if not medicine_name:
            return jsonify({'error': 'Please provide a medicine name'}), 400
        
        # Build the prompt for Gemini
        prompt = f"""You are a pharmaceutical information assistant. Provide general information about a medicine.

IMPORTANT: This is educational information only. Do NOT provide medical recommendations. Always advise consulting a doctor.

LANGUAGE INSTRUCTION: Please respond ENTIRELY in {language}. All text, headers, and bullet points should be in {language}.

Medicine: {medicine_name}

Please provide:
1. **What It Is**: Basic description of the medicine
2. **Common Uses**: What this medicine is typically used for (general information)
3. **How It Works**: Simple explanation of the mechanism
4. **Possible Side Effects**: Common side effects (if any)
5. **Drug Interactions**: Important interactions to be aware of
6. **Dosage Information**: General dosage range (emphasize doctor should prescribe)
7. **Precautions**: Who should NOT take this medicine
8. **Storage**: How to store this medicine

Always include: "CONSULT YOUR DOCTOR OR PHARMACIST before taking this medicine. This is general information only, not medical advice."

If the medicine is not well-known or doesn't exist, politely state that and suggest consulting a healthcare provider.
Remember: Respond completely in {language}."""

        # Call Gemini API via helper
        text, err = call_gemini(prompt)
        if err:
            return jsonify({'error': f'Failed to retrieve medicine information: {err}'}), 503

        return jsonify({
            'success': True,
            'medicine_info': text,
            'medicine_name': medicine_name,
            'disclaimer': 'This is educational information about medicines. Always consult your doctor or pharmacist before taking any medication.'
        }), 200
    except Exception as e:
        print(f"Medicine info error: {str(e)}")
        return jsonify({'error': f'Failed to retrieve medicine information: {str(e)}'}), 500

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({'status': 'healthy', 'message': 'EzyHeal API is running with all features'}), 200

@app.route('/')
def index():
    """Serve the main index page"""
    return send_file('index.html')

@app.route('/style.css')
def serve_css():
    """Serve the CSS file"""
    return send_file('style.css', mimetype='text/css')

@app.route('/script.js')
def serve_js():
    """Serve the JavaScript file"""
    return send_file('script.js', mimetype='application/javascript')

@app.route('/api_dashboard.html')
def api_dashboard():
    """Serve the API dashboard page"""
    return send_file('api_dashboard.html')

@app.route('/test_auth.html')
def test_auth():
    """Serve the authentication test page"""
    return send_file('test_auth.html')

@app.route('/admin')
def admin_page():
    """Serve the admin dashboard page"""
    return send_file('admin.html')

@app.route('/admin.html')
def admin_page_html():
    """Serve the admin dashboard page with .html extension"""
    return send_file('admin.html')

# ==================== ORDERS API ====================

@app.route('/api/orders', methods=['POST'])
@app.route('/api/orders/create', methods=['POST'])
def create_order():
    """Create a new order"""
    try:
        data = request.json
        user_id = data.get('user_id')
        items = data.get('items', [])
        
        # Handle both total_amount and total field names - use total_amount preferentially
        total_amount = data.get('total_amount')
        total = data.get('total')
        
        # Prefer total_amount, fallback to total, then calculate from items
        if total_amount is not None and total_amount > 0:
            total = total_amount
        elif total is not None and total > 0:
            pass  # Use total as is
        else:
            # Calculate from items if both are missing
            subtotal = sum(float(item.get('price', 0)) * float(item.get('quantity', 1)) for item in items)
            total = subtotal + 50  # Add delivery charge
        
        # Get subtotal
        if data.get('subtotal'):
            subtotal = data.get('subtotal')
        else:
            subtotal = sum(float(item.get('price', 0)) * float(item.get('quantity', 1)) for item in items)
        
        delivery_charge = data.get('delivery_charge', 50)
        
        payment_method = data.get('payment_method', 'cod')
        
        # Handle customer data - can be nested object or flat fields
        customer = data.get('customer', {})
        if customer:
            first_name = customer.get('first_name', '')
            last_name = customer.get('last_name', '')
            customer_name = f"{first_name} {last_name}".strip() or data.get('customer_name', '')
            customer_email = customer.get('email', '') or data.get('customer_email', '')
            shipping_address = customer.get('address', '') or data.get('shipping_address', '')
        else:
            customer_name = data.get('customer_name', '')
            customer_email = data.get('customer_email', '')
            shipping_address = data.get('shipping_address', '')
        
        customer_phone = data.get('customer_phone', '')
        
        if not user_id:
            return jsonify({'error': 'User ID is required'}), 400
        if not items:
            return jsonify({'error': 'Order must contain at least one item'}), 400
        
        conn = get_db_conn()
        cursor = conn.cursor()
        
        # Convert items to JSON string
        import json
        items_json = json.dumps(items)
        
        cursor.execute('''
            INSERT INTO orders (user_id, items, subtotal, delivery_charge, total, 
                               payment_method, payment_status, shipping_address,
                               customer_name, customer_email, customer_phone, status)
            VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?, 'confirmed')
        ''', (user_id, items_json, subtotal, delivery_charge, total, 
              payment_method, shipping_address, customer_name, customer_email, customer_phone))
        
        order_id = cursor.lastrowid
        
        # Decrement stock for each item in the order
        for item in items:
            item_name = item.get('name')
            quantity_ordered = int(item.get('quantity', 1))
            
            if item_name and quantity_ordered > 0:
                # Update medicines table
                cursor.execute('''
                    UPDATE medicines 
                    SET stock_quantity = stock_quantity - ?
                    WHERE name = ? AND stock_quantity >= ?
                ''', (quantity_ordered, item_name, quantity_ordered))
                
                # Also try to update lab_tests table in case it's a lab test
                cursor.execute('''
                    UPDATE lab_tests 
                    SET stock_quantity = stock_quantity - ?
                    WHERE name = ? AND stock_quantity >= ?
                ''', (quantity_ordered, item_name, quantity_ordered))
        
        conn.commit()
        conn.close()
        
        # Send order confirmation email
        if customer_email:
            try:
                send_order_confirmation(
                    customer_email=customer_email,
                    customer_name=customer_name,
                    order_id=order_id,
                    items=items,
                    subtotal=subtotal,
                    delivery_charge=delivery_charge,
                    total=total,
                    payment_method=payment_method
                )
            except Exception as email_error:
                print(f"Warning: Failed to send order confirmation email: {email_error}")
                # Don't fail the order if email fails
        
        return jsonify({
            'message': 'Order placed successfully',
            'order_id': order_id,
            'status': 'confirmed',
            'total': total
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/orders/<int:user_id>', methods=['GET'])
def get_user_orders(user_id):
    """Get all orders for a user"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        cursor.execute('''
            SELECT id, items, subtotal, delivery_charge, total, status, 
                   payment_method, payment_status, shipping_address,
                   customer_name, customer_email, customer_phone, created_at
            FROM orders 
            WHERE user_id = ?
            ORDER BY created_at DESC
        ''', (user_id,))
        
        orders = []
        import json
        for row in cursor.fetchall():
            try:
                items = json.loads(row[1]) if row[1] else []
            except:
                items = []
            
            orders.append({
                'id': row[0],
                'items': items,
                'subtotal': row[2],
                'delivery_charge': row[3],
                'total': row[4],
                'total_amount': row[4],  # Also return as total_amount for frontend compatibility
                'status': row[5],
                'payment_method': row[6],
                'payment_status': row[7],
                'shipping_address': row[8],
                'customer_name': row[9],
                'customer_email': row[10],
                'customer_phone': row[11],
                'created_at': row[12],
                'order_date': row[12]
            })
        
        conn.close()
        return jsonify({'orders': orders}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/orders/<int:order_id>/status', methods=['PUT'])
def update_order_status(order_id):
    """Update order status"""
    try:
        data = request.json
        status = data.get('status')
        
        if not status:
            return jsonify({'error': 'Status is required'}), 400
        
        valid_statuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']
        if status not in valid_statuses:
            return jsonify({'error': f'Invalid status. Must be one of: {valid_statuses}'}), 400
        
        conn = get_db_conn()
        cursor = conn.cursor()
        
        cursor.execute('''
            UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        ''', (status, order_id))
        
        if cursor.rowcount == 0:
            conn.close()
            return jsonify({'error': 'Order not found'}), 404
        
        conn.commit()
        conn.close()
        
        return jsonify({'message': 'Order status updated', 'status': status}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== BACKGROUND CLEANUP SCHEDULER ====================

def cleanup_old_appointments():
    """Delete appointments older than 2 days"""
    while True:
        try:
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            # Calculate date 2 days ago
            cutoff_date = (datetime.now() - timedelta(days=2)).strftime('%Y-%m-%d')
            
            # Delete old hospital appointments
            cursor.execute('''
                DELETE FROM appointments 
                WHERE appointment_date < ? AND hospital_id IS NOT NULL
            ''', (cutoff_date,))
            deleted_hospital = cursor.rowcount
            
            # Delete old lab test bookings if table exists
            try:
                cursor.execute('''
                    DELETE FROM lab_test_bookings 
                    WHERE booking_date < ?
                ''', (cutoff_date,))
                deleted_lab = cursor.rowcount
            except:
                deleted_lab = 0
            
            conn.commit()
            conn.close()
            
            if deleted_hospital > 0 or deleted_lab > 0:
                print(f"[Cleanup] Deleted {deleted_hospital} old hospital appointments and {deleted_lab} old lab bookings")
            
        except Exception as e:
            print(f"[Cleanup Error] {str(e)}")
        
        # Sleep for 2 days (172800 seconds)
        # For testing, you can use shorter intervals like 60 seconds
        time.sleep(172800)  # 2 days in seconds


if __name__ == '__main__':
    init_db()
    
    # Register blueprints after testing main route
    # app.register_blueprint(hospital_bp)
    app.register_blueprint(lab_test_bp)
    
    # Start background cleanup thread
    # cleanup_thread = threading.Thread(target=cleanup_old_appointments, daemon=True)
    # cleanup_thread.start()
    # print("Background cleanup scheduler started (runs every 2 days)")
    
    print("Starting EzyHeal API server with comprehensive features...")
    print("API will be available at http://localhost:5555")
    app.run(debug=True, use_reloader=False, host='0.0.0.0', port=5555)
