from flask import Flask, jsonify
import sqlite3

app = Flask(__name__)

@app.route('/api/admin/appointments', methods=['GET'])
def admin_get_appointments():
    """Get all appointments (admin)"""
    return jsonify({
        'appointments': [
            {
                'id': 1,
                'user_name': 'Test User',
                'appointment_date': '2026-02-15',
                'appointment_time': '10:00 AM',
                'status': 'scheduled',
                'payment_status': 'paid'
            }
        ]
    }), 200

@app.route('/test', methods=['GET'])
def test():
    return jsonify({'message': 'Test works'}), 200

if __name__ == '__main__':
    app.run(debug=True, port=5001)