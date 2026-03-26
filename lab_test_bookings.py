from flask import Blueprint, request, jsonify
import sqlite3
import os
from datetime import datetime, timedelta
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

lab_test_bp = Blueprint('lab_test_bp', __name__)

# Database file (match main app)
DB_FILE = os.getenv('DB_FILE', 'ezyheal.db')

# Email Configuration
EMAIL_ADDRESS = 'ezy.heal12@gmail.com'
EMAIL_PASSWORD = 'toyzdhhngmxxxlby'
SMTP_SERVER = 'smtp.gmail.com'
SMTP_PORT = 587

def get_db_conn():
    conn = sqlite3.connect(DB_FILE, timeout=15, check_same_thread=False)
    conn.execute('PRAGMA journal_mode=WAL;')
    conn.execute('PRAGMA busy_timeout = 15000;')
    return conn

def send_email(to_email, subject, body, is_html=False):
    """Send email notification"""
    try:
        if not EMAIL_ADDRESS or not EMAIL_PASSWORD:
            print(f"[EMAIL] To: {to_email}, Subject: {subject}")
            return True
        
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
        return True
    except Exception as e:
        print(f"Email error: {str(e)}")
        return False

def send_lab_test_confirmation(user_email, user_name, lab_name, test_name, appointment_date, appointment_time, fee=100.0):
    """Send lab test booking confirmation email"""
    try:
        subject = "🧪 Lab Test Booking Confirmed - EzyHeal"
        
        html_body = f"""<!DOCTYPE html>
<html>
<head>
    <style>
        body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5; margin: 0; padding: 0; }}
        .container {{ max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); }}
        .header {{ background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; }}
        .header h1 {{ margin: 0; font-size: 28px; }}
        .header p {{ margin: 5px 0 0 0; opacity: 0.9; }}
        .content {{ padding: 30px; }}
        .section {{ margin: 20px 0; }}
        .section-title {{ color: #667eea; font-weight: bold; font-size: 16px; margin-bottom: 10px; border-bottom: 2px solid #667eea; padding-bottom: 8px; }}
        .test-details {{ background-color: #f8f9ff; border-left: 4px solid #667eea; padding: 15px; margin: 15px 0; border-radius: 5px; }}
        .detail-row {{ display: flex; justify-content: space-between; padding: 8px 0; color: #333; }}
        .detail-label {{ font-weight: 600; color: #555; }}
        .detail-value {{ color: #667eea; font-weight: bold; }}
        .fee-box {{ background-color: #fff5e6; border: 2px solid #ffc107; padding: 15px; border-radius: 8px; margin: 15px 0; text-align: center; }}
        .fee-label {{ color: #666; font-size: 14px; margin-bottom: 5px; }}
        .fee-amount {{ font-size: 28px; font-weight: bold; color: #ff9800; }}
        .instructions {{ background-color: #e8f5e9; border-left: 4px solid #4caf50; padding: 15px; margin: 15px 0; border-radius: 5px; font-size: 14px; }}
        .instructions h4 {{ margin: 0 0 10px 0; color: #2e7d32; }}
        .instructions li {{ margin: 5px 0; color: #333; }}
        .footer {{ text-align: center; padding: 20px; border-top: 1px solid #eee; color: #888; font-size: 12px; }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🧪 Lab Test Booked!</h1>
            <p>Your lab test booking has been confirmed</p>
        </div>
        
        <div class="content">
            <div class="section">
                <p>Dear <strong>{user_name}</strong>,</p>
                <p>Thank you for booking your lab test with EzyHeal. Your booking has been confirmed and payment received.</p>
            </div>
            
            <div class="section">
                <div class="section-title">📋 Lab Test Details</div>
                <div class="test-details">
                    <div class="detail-row">
                        <span class="detail-label">Lab:</span>
                        <span class="detail-value">{lab_name}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label">Test:</span>
                        <span class="detail-value">{test_name}</span>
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
                    <div class="fee-label">Lab Test Confirmation Fee</div>
                    <div class="fee-amount">₹{fee}</div>
                    <p style="margin: 5px 0 0 0; color: #666; font-size: 13px;">Payment Status: <strong style="color: #4caf50;">Received ✓</strong></p>
                </div>
            </div>
            
            <div class="section">
                <div class="instructions">
                    <h4>📌 Important Instructions:</h4>
                    <ul style="margin: 0; padding-left: 20px;">
                        <li>Arrive at the lab 10-15 minutes before your appointment time</li>
                        <li>Carry a valid photo ID for verification</li>
                        <li>Follow any pre-test instructions (fasting, etc.) provided by the lab</li>
                        <li>Your test results will be available within 24-48 hours</li>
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
</html>"""
        
        return send_email(user_email, subject, html_body, is_html=True)
    except Exception as e:
        print(f"Error sending lab test confirmation: {e}")
        return False

# Lab data
LABS = {
    'lab-pathology-center': {
        'name': 'Apollo Pathology Center',
        'address': 'Ellis Bridge, Ahmedabad, Gujarat',
        'phone': '+91-79-2754-6666',
        'email': 'pathology@apollo.com'
    },
    'lab-diagnostic': {
        'name': 'Diagnostic Health Center',
        'address': 'Opp. Lal Darwaza, Ahmedabad, Gujarat',
        'phone': '+91-79-2156-7777',
        'email': 'diagnostic@health.com'
    },
    'lab-anamoly': {
        'name': 'Anamoly Diagnostic Labs',
        'address': 'Chandkheda, Ahmedabad, Gujarat',
        'phone': '+91-79-2889-8888',
        'email': 'anamoly@labs.com'
    },
    'lab-thyrocare': {
        'name': 'Thyrocare Lab Center',
        'address': 'Mithakhali Six Roads, Ahmedabad, Gujarat',
        'phone': '+91-79-2656-9999',
        'email': 'thyrocare@labs.com'
    }
}

# Lab tests available
LAB_TESTS = {
    'test-full-body': {
        'name': 'Full Body Checkup',
        'price': 1999,
        'description': 'Comprehensive health screening including 70+ parameters.'
    },
    'test-diabetes': {
        'name': 'Diabetes Screening',
        'price': 499,
        'description': 'Complete diabetes profile including HbA1c and glucose levels.'
    },
    'test-covid': {
        'name': 'COVID-19 RT-PCR',
        'price': 700,
        'description': 'Gold standard test for detecting active COVID-19 infection.'
    },
    'test-thyroid': {
        'name': 'Thyroid Profile',
        'price': 550,
        'description': 'Complete thyroid function test including T3, T4, and TSH.'
    },
    'test-heart': {
        'name': 'Heart Health Test',
        'price': 1200,
        'description': 'Cardiac risk assessment with lipid profile and ECG.'
    },
    'test-liver': {
        'name': 'Liver Function Test',
        'price': 800,
        'description': 'Evaluates liver health through enzyme and protein levels.'
    },
    'test-vitamin': {
        'name': 'Vitamin D Deficiency',
        'price': 1100,
        'description': 'Measures Vitamin D levels in blood for bone health assessment.'
    },
    'test-cbc': {
        'name': 'CBC (Blood Test)',
        'price': 300,
        'description': 'Complete Blood Count measuring RBC, WBC, platelets, and hemoglobin.'
    }
}

# Time slots available for lab tests
LAB_TIME_SLOTS = [
    '07:00 AM', '08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', 
    '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM',
    '12:30 PM', '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM',
    '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM',
    '05:30 PM', '06:00 PM', '06:30 PM', '07:00 PM'
]


@lab_test_bp.route('/api/lab-tests-available', methods=['GET'])
def get_available_tests():
    """Get all available lab tests from database"""
    try:
        conn = get_db_conn()
        cursor = conn.cursor()
        
        cursor.execute('SELECT id, name, price, description FROM lab_tests')
        
        tests_list = []
        for row in cursor.fetchall():
            tests_list.append({
                'id': row[0],
                'name': row[1],
                'price': row[2],
                'description': row[3]
            })
        
        conn.close()
        return jsonify({'tests': tests_list}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@lab_test_bp.route('/api/lab-tests/available-slots', methods=['GET'])
def get_available_slots():
    """Get available time slots for a lab on a specific date"""
    try:
        lab_id = request.args.get('lab_id')
        test_id = request.args.get('test_id')
        date = request.args.get('date')

        if not lab_id or not test_id or not date:
            return jsonify({'error': 'lab_id, test_id and date are required'}), 400

        # Validate lab_id and test_id exist in database
        conn = get_db_conn()
        cursor = conn.cursor()
        
        cursor.execute('SELECT COUNT(*) FROM labs WHERE id = ?', (lab_id,))
        if cursor.fetchone()[0] == 0:
            conn.close()
            return jsonify({'error': 'Invalid lab ID'}), 400

        cursor.execute('SELECT COUNT(*) FROM lab_tests WHERE id = ?', (test_id,))
        if cursor.fetchone()[0] == 0:
            conn.close()
            return jsonify({'error': 'Invalid test ID'}), 400

        # Validate date is not in the past
        try:
            requested_date = datetime.strptime(date, '%Y-%m-%d').date()
            if requested_date < datetime.utcnow().date():
                conn.close()
                return jsonify({'slots': [], 'message': 'Cannot view past dates'}), 200
        except Exception:
            pass

        try:
            cursor.execute('''
                SELECT appointment_time FROM appointments 
                WHERE lab_id = ? AND test_id = ? AND DATE(appointment_date) = ? AND status != 'cancelled'
            ''', (lab_id, test_id, date))

            booked_times = [row[0] for row in cursor.fetchall()]
        except Exception as db_error:
            print(f"Database query error: {db_error}")
            booked_times = []
        finally:
            conn.close()

        slots = []
        for time_slot in LAB_TIME_SLOTS:
            slots.append({
                'time': time_slot,
                'booked': time_slot in booked_times
            })

        return jsonify({'slots': slots}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@lab_test_bp.route('/api/lab-tests/book', methods=['POST'])
def book_lab_test():
    """Book a lab test with payment confirmation"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        lab_id = data.get('lab_id')
        test_id = data.get('test_id')
        appointment_date = data.get('appointment_date')
        appointment_time = data.get('appointment_time')
        payment_confirmed = data.get('payment_confirmed', False)
        
        # Validate required fields
        if not all([user_id, lab_id, test_id, appointment_date, appointment_time]):
            return jsonify({'error': 'Missing required fields'}), 400

        # Check if user is logged in and exists
        conn = get_db_conn()
        cursor = conn.cursor()
        
        # Validate lab_id and test_id exist in database
        cursor.execute('SELECT COUNT(*) FROM labs WHERE id = ?', (lab_id,))
        if cursor.fetchone()[0] == 0:
            conn.close()
            return jsonify({'error': 'Invalid lab ID'}), 400

        cursor.execute('SELECT COUNT(*) FROM lab_tests WHERE id = ?', (test_id,))
        if cursor.fetchone()[0] == 0:
            conn.close()
            return jsonify({'error': 'Invalid test ID'}), 400

        if appointment_time not in LAB_TIME_SLOTS:
            conn.close()
            return jsonify({'error': 'Invalid time slot'}), 400
        
        # Validate appointment date is not in the past
        try:
            appointment_date_obj = datetime.strptime(appointment_date, '%Y-%m-%d').date()
            today = datetime.now().date()
            if appointment_date_obj < today:
                conn.close()
                return jsonify({'error': 'Cannot book appointment for a past date. Please select a future date.'}), 400
        except ValueError:
            conn.close()
            return jsonify({'error': 'Invalid date format'}), 400
        
        # Check if user exists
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
            WHERE lab_id = ? AND test_id = ? AND DATE(appointment_date) = ? 
            AND appointment_time = ? AND status != 'cancelled'
        ''', (lab_id, test_id, appointment_date, appointment_time))

        if cursor.fetchone():
            conn.close()
            return jsonify({'error': 'This time slot is already booked'}), 400

        # Book the test with payment details
        cursor.execute('''
            INSERT INTO appointments (user_id, lab_id, test_id, appointment_date, appointment_time, status, 
                                     confirmation_fee, payment_status)
            VALUES (?, ?, ?, ?, ?, 'scheduled', 100.0, 'paid')
        ''', (user_id, lab_id, test_id, f"{appointment_date} {appointment_time}", appointment_time))

        appointment_id = cursor.lastrowid

        # Record payment in payment history
        cursor.execute('''
            INSERT INTO payment_history 
            (user_id, order_type, order_id, amount, payment_method, payment_status, transaction_id, customer_email)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            user_id, 'lab_test', appointment_id, 100.0, 
            'paid', 'paid', f"LAB_PAY_{user_id}_{appointment_date.replace('-', '')}", user_email
        ))

        conn.commit()
        
        # Get lab and test info from database for response and email
        cursor.execute('SELECT name FROM labs WHERE id = ?', (lab_id,))
        lab_name = cursor.fetchone()[0]
        
        cursor.execute('SELECT name FROM lab_tests WHERE id = ?', (test_id,))
        test_name = cursor.fetchone()[0]
        
        conn.close()

        # Send confirmation email
        send_lab_test_confirmation(
            user_email=user_email,
            user_name=user_name,
            lab_name=lab_name,
            test_name=test_name,
            appointment_date=appointment_date,
            appointment_time=appointment_time,
            fee=100.0
        )

        return jsonify({
            'success': True,
            'appointment_id': appointment_id,
            'lab': {'name': lab_name, 'id': lab_id},
            'test': {'name': test_name, 'id': test_id},
            'appointment_date': appointment_date,
            'appointment_time': appointment_time,
            'confirmation_fee': 100.0,
            'message': 'Lab test booked successfully!'
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@lab_test_bp.route('/api/lab-tests/book-with-payment', methods=['POST'])
def book_lab_test_with_payment():
    """Book lab test with payment processing"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        lab_id = data.get('lab_id')
        test_id = data.get('test_id')
        appointment_date = data.get('appointment_date')
        appointment_time = data.get('appointment_time')
        payment_method = data.get('payment_method')
        patient_name = data.get('patient_name')
        patient_email = data.get('patient_email')
        patient_phone = data.get('patient_phone')
        confirmation_fee = data.get('confirmation_fee', 100)
        payment_details = data.get('payment_details', {})

        # Validate required fields
        if not all([user_id, lab_id, test_id, appointment_date, appointment_time, payment_method, patient_name, patient_email, patient_phone]):
            return jsonify({'error': 'Missing required fields'}), 400

        # Validate booking date is not in the past
        try:
            appointment_date_obj = datetime.strptime(appointment_date, '%Y-%m-%d').date()
            today = datetime.now().date()
            if appointment_date_obj < today:
                return jsonify({'error': 'Cannot book appointment for a past date. Please select a future date.'}), 400
        except ValueError:
            return jsonify({'error': 'Invalid date format'}), 400

        # Validate payment method
        valid_payment_methods = ['credit_card', 'debit_card', 'bank_transfer', 'upi', 'cash']
        if payment_method not in valid_payment_methods:
            return jsonify({'error': 'Invalid payment method'}), 400

        if appointment_time not in LAB_TIME_SLOTS:
            return jsonify({'error': 'Invalid time slot'}), 400

        conn = get_db_conn()
        cursor = conn.cursor()

        # Validate lab_id and test_id exist in database
        cursor.execute('SELECT COUNT(*) FROM labs WHERE id = ?', (lab_id,))
        if cursor.fetchone()[0] == 0:
            conn.close()
            return jsonify({'error': 'Invalid lab ID'}), 400

        cursor.execute('SELECT COUNT(*) FROM lab_tests WHERE id = ?', (test_id,))
        if cursor.fetchone()[0] == 0:
            conn.close()
            return jsonify({'error': 'Invalid test ID'}), 400

        # Check if slot is available
        cursor.execute('''
            SELECT id FROM appointments 
            WHERE lab_id = ? AND test_id = ? AND DATE(appointment_date) = ? 
            AND appointment_time = ? AND status != 'cancelled'
        ''', (lab_id, test_id, appointment_date, appointment_time))

        if cursor.fetchone():
            conn.close()
            return jsonify({'error': 'This time slot is already booked'}), 400

        # Process payment (in real implementation, this would call Razorpay or payment gateway)
        # For now, we simulate successful payment
        payment_id = f"LABPAY_{user_id}_{appointment_date.replace('-', '')}_{appointment_time.replace(':', '')}"
        
        # Create appointment with payment status
        cursor.execute('''
            INSERT INTO appointments 
            (user_id, lab_id, test_id, appointment_date, appointment_time, status, payment_status, payment_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (user_id, lab_id, test_id, f"{appointment_date} {appointment_time}", appointment_time, 'scheduled', 'paid', payment_id))

        appointment_id = cursor.lastrowid

        # Record payment in payment history
        cursor.execute('''
            INSERT INTO payment_history 
            (user_id, order_type, order_id, amount, payment_method, payment_status, transaction_id, customer_email, customer_phone)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            user_id, 'lab_test', appointment_id, confirmation_fee, 
            payment_method, 'paid', payment_id, patient_email, patient_phone
        ))

        conn.commit()
        
        # Get lab and test info from database for response
        cursor.execute('SELECT name FROM labs WHERE id = ?', (lab_id,))
        lab_name = cursor.fetchone()[0]
        
        cursor.execute('SELECT name, price FROM lab_tests WHERE id = ?', (test_id,))
        test_result = cursor.fetchone()
        test_name = test_result[0] if test_result else 'Unknown Test'
        
        conn.close()

        # Send confirmation email
        send_lab_test_confirmation(
            user_email=patient_email,
            user_name=patient_name,
            lab_name=lab_name,
            test_name=test_name,
            appointment_date=appointment_date,
            appointment_time=appointment_time,
            fee=confirmation_fee
        )

        return jsonify({
            'success': True,
            'appointment_id': appointment_id,
            'lab': {'name': lab_name, 'id': lab_id},
            'test': {'name': test_name, 'id': test_id},
            'appointment_date': appointment_date,
            'appointment_time': appointment_time,
            'confirmation_fee': confirmation_fee,
            'payment_id': payment_id,
            'patient_name': patient_name,
            'patient_email': patient_email,
            'payment_status': 'paid',
            'message': 'Lab test booked and payment processed successfully!'
        }), 201
    except Exception as e:
        import traceback
        error_msg = str(e)
        error_type = type(e).__name__
        error_trace = traceback.format_exc()
        print(f"\n[LAB BOOKING ERROR] Type: {error_type}, Message: {error_msg}")
        print(f"[LAB BOOKING STACK TRACE]\n{error_trace}\n")
        return jsonify({'error': f"{error_type}: {error_msg}", 'debug': 'Check server logs'}), 500


@lab_test_bp.route('/api/lab-tests/<int:user_id>', methods=['GET'])
def get_user_lab_tests(user_id):
    """Get user lab test bookings"""
    try:
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()

        cursor.execute('''
            SELECT id, lab_id, test_id, appointment_date, appointment_time, status, payment_status, created_at
            FROM appointments 
            WHERE user_id = ? AND lab_id IS NOT NULL
            ORDER BY appointment_date DESC
        ''', (user_id,))

        bookings = []
        for row in cursor.fetchall():
            lab_id = row[1]
            test_id = row[2]
            
            # Query database for lab info
            cursor.execute('SELECT name, address, phone FROM labs WHERE id = ?', (lab_id,))
            lab_result = cursor.fetchone()
            lab_name = lab_result[0] if lab_result else 'Unknown Lab'
            lab_address = lab_result[1] if lab_result else ''
            lab_phone = lab_result[2] if lab_result else ''
            
            # Query database for test info
            cursor.execute('SELECT name, price FROM lab_tests WHERE id = ?', (test_id,))
            test_result = cursor.fetchone()
            test_name = test_result[0] if test_result else 'Unknown Test'
            test_price = test_result[1] if test_result else 0
            
            bookings.append({
                'id': row[0],
                'lab_id': lab_id,
                'test_id': test_id,
                'lab_name': lab_name,
                'lab_address': lab_address,
                'lab_phone': lab_phone,
                'test_name': test_name,
                'test_price': test_price,
                'appointment_date': row[3],
                'appointment_time': row[4],
                'status': row[5],
                'payment_status': row[6],
                'created_at': row[7]
            })

        conn.close()
        return jsonify({'lab_tests': bookings}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@lab_test_bp.route('/api/admin/lab-tests', methods=['GET'])
def admin_get_lab_tests():
    """Get all lab test bookings (admin)"""
    try:
        conn = get_db_conn()
        cursor = conn.cursor()

        cursor.execute('''
            SELECT a.id, a.user_id, u.name, u.email, a.appointment_date, a.appointment_time,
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
                'appointment_date': row[4],
                'appointment_time': row[5],
                'status': row[6],
                'payment_status': row[7],
                'created_at': row[8],
                'lab_name': row[9] or 'N/A',
                'test_name': row[10] or 'N/A'
            })

        conn.close()
        return jsonify({'lab_tests': lab_tests}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@lab_test_bp.route('/api/lab-tests/<int:appointment_id>/cancel', methods=['POST'])
def cancel_lab_test(appointment_id):
    """Cancel a lab test booking"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')

        if not user_id:
            return jsonify({'error': 'User ID is required'}), 400

        conn = get_db_conn()
        cursor = conn.cursor()

        cursor.execute('''
            SELECT id FROM appointments WHERE id = ? AND user_id = ? AND lab_id IS NOT NULL
        ''', (appointment_id, user_id))

        if not cursor.fetchone():
            conn.close()
            return jsonify({'error': 'Lab test booking not found'}), 404

        cursor.execute('''
            UPDATE appointments SET status = 'cancelled' WHERE id = ?
        ''', (appointment_id,))

        conn.commit()
        conn.close()

        return jsonify({
            'success': True,
            'message': 'Lab test booking cancelled successfully'
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500
