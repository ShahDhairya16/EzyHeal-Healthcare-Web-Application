import sqlite3
import requests

# Test 1: Check database directly
try:
    conn = sqlite3.connect('ezyheal.db')
    cursor = conn.cursor()
    
    # Check if appointments table exists
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='appointments'")
    result = cursor.fetchone()
    print(f"Appointments table exists: {result is not None}")
    
    if result:
        # Try to query appointments
        cursor.execute("SELECT COUNT(*) FROM appointments WHERE hospital_id IS NOT NULL")
        count = cursor.fetchone()[0]
        print(f"Hospital appointments count: {count}")
    
    conn.close()
    print("Database test: SUCCESS")
except Exception as e:
    print(f"Database test failed: {e}")

print("=" * 50)

# Test 2: Try API endpoint directly
try:
    response = requests.get("http://localhost:5000/api/admin/appointments")
    print(f"API Response Status: {response.status_code}")
    print(f"API Response: {response.text}")
except Exception as e:
    print(f"API test failed: {e}")