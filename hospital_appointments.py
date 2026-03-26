from flask import Blueprint, request, jsonify
import sqlite3
import os

hospital_bp = Blueprint('hospital_bp', __name__)

# Database file (match main app)
DB_FILE = os.getenv('DB_FILE', 'ezyheal.db')

def get_db_conn():
    conn = sqlite3.connect(DB_FILE, timeout=15, check_same_thread=False)
    conn.execute('PRAGMA journal_mode=WAL;')
    conn.execute('PRAGMA busy_timeout = 15000;')
    return conn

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

# Time slots available
TIME_SLOTS = ['09:00 AM', '10:30 AM', '02:00 PM', '04:00 PM']


@hospital_bp.route('/api/hospitals', methods=['GET'])
def get_hospitals():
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


@hospital_bp.route('/api/hospital-appointments/available-slots', methods=['GET'])
def get_available_slots():
    try:
        hospital_id = request.args.get('hospital_id')
        date = request.args.get('date')

        if not hospital_id or not date:
            return jsonify({'error': 'hospital_id and date are required'}), 400

        if hospital_id not in HOSPITALS:
            return jsonify({'error': 'Invalid hospital ID'}), 400

        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()

        cursor.execute('''
            SELECT appointment_time FROM appointments 
            WHERE hospital_id = ? AND DATE(appointment_date) = ? AND status != 'cancelled'
        ''', (hospital_id, date))

        booked_times = [row[0] for row in cursor.fetchall()]
        conn.close()

        slots = []
        for time_slot in TIME_SLOTS:
            slots.append({
                'time': time_slot,
                'booked': time_slot in booked_times
            })

        return jsonify({'slots': slots}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@hospital_bp.route('/api/hospital-appointments/book', methods=['POST'])
def book_hospital_appointment():
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        hospital_id = data.get('hospital_id')
        appointment_date = data.get('appointment_date')
        appointment_time = data.get('appointment_time')

        if not all([user_id, hospital_id, appointment_date, appointment_time]):
            return jsonify({'error': 'Missing required fields'}), 400

        if hospital_id not in HOSPITALS:
            return jsonify({'error': 'Invalid hospital ID'}), 400

        if appointment_time not in TIME_SLOTS:
            return jsonify({'error': 'Invalid time slot'}), 400

        conn = get_db_conn()
        cursor = conn.cursor()

        cursor.execute('''
            SELECT id FROM appointments 
            WHERE hospital_id = ? AND DATE(appointment_date) = ? 
            AND appointment_time = ? AND status != 'cancelled'
        ''', (hospital_id, appointment_date, appointment_time))

        if cursor.fetchone():
            conn.close()
            return jsonify({'error': 'This time slot is already booked'}), 400

        cursor.execute('''
            INSERT INTO appointments (user_id, hospital_id, appointment_date, appointment_time, status)
            VALUES (?, ?, ?, ?, 'scheduled')
        ''', (user_id, hospital_id, f"{appointment_date} {appointment_time}", appointment_time))

        appointment_id = cursor.lastrowid
        conn.commit()
        conn.close()

        return jsonify({
            'success': True,
            'appointment_id': appointment_id,
            'hospital': HOSPITALS[hospital_id],
            'appointment_date': appointment_date,
            'appointment_time': appointment_time,
            'message': 'Appointment booked successfully!'
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@hospital_bp.route('/api/hospital-appointments/<int:user_id>', methods=['GET'])
def get_user_hospital_appointments(user_id):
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


@hospital_bp.route('/api/hospital-appointments/<int:appointment_id>/cancel', methods=['POST'])
def cancel_hospital_appointment(appointment_id):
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

@hospital_bp.route('/api/hospital-appointments/book-with-payment', methods=['POST'])
def book_hospital_appointment_with_payment():
    """Book appointment with payment processing"""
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
        payment_details = data.get('payment_details', {})

        # Validate required fields
        if not all([user_id, hospital_id, appointment_date, appointment_time, payment_method, patient_name, patient_email, patient_phone]):
            return jsonify({'error': 'Missing required fields'}), 400

        if hospital_id not in HOSPITALS:
            return jsonify({'error': 'Invalid hospital ID'}), 400

        if appointment_time not in TIME_SLOTS:
            return jsonify({'error': 'Invalid time slot'}), 400

        # Validate payment method
        valid_payment_methods = ['credit_card', 'debit_card', 'bank_transfer', 'upi', 'cash']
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

        # Process payment (in real implementation, this would call Razorpay or payment gateway)
        # For now, we simulate successful payment
        payment_id = f"PAY_{user_id}_{appointment_date.replace('-', '')}_{appointment_time.replace(':', '')}"
        
        # Create appointment with payment status
        cursor.execute('''
            INSERT INTO appointments 
            (user_id, hospital_id, appointment_date, appointment_time, status, payment_status, payment_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (user_id, hospital_id, f"{appointment_date} {appointment_time}", appointment_time, 'scheduled', 'paid', payment_id))

        appointment_id = cursor.lastrowid

        # Record payment in payment history
        cursor.execute('''
            INSERT INTO payment_history 
            (user_id, order_type, order_id, amount, payment_method, payment_status, transaction_id, customer_email, customer_phone)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            user_id, 'appointment', appointment_id, confirmation_fee, 
            payment_method, 'paid', payment_id, patient_email, patient_phone
        ))

        conn.commit()
        conn.close()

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
            'message': 'Appointment booked and payment processed successfully!'
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500
