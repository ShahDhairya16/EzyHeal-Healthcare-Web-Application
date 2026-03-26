import sqlite3

conn = sqlite3.connect('ezyheal.db')
cursor = conn.cursor()

# Check tables
cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
tables = cursor.fetchall()
print('Tables:', tables)

# Check if appointments table exists and has data
try:
    cursor.execute("SELECT COUNT(*) FROM appointments")
    count = cursor.fetchone()
    print('Appointments count:', count[0])
    
    # Get first few appointments
    cursor.execute("SELECT * FROM appointments LIMIT 3")
    appointments = cursor.fetchall()
    print('Sample appointments:', appointments)
    
    # Check the schema of appointments table
    cursor.execute("PRAGMA table_info(appointments)")
    schema = cursor.fetchall()
    print('Appointments table schema:', schema)
except Exception as e:
    print('Error checking appointments:', e)

conn.close()