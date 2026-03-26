#!/usr/bin/env python
import sys
import traceback
from lab_test_bookings import book_lab_test_with_payment

# Test the booking function directly  
try:
    # Mock the request data that would come from the frontend
    test_data = {
        'user_id': 1,
        'lab_id': 1,
        'test_id': 1,
        'appointment_date': '2026-02-15',
        'appointment_time': '09:00 AM',
        'payment_method': 'credit_card',
        'patient_name': 'John Doe',
        'patient_email': 'john@example.com',
        'patient_phone': '9876543210',
        'confirmation_fee': 100,
        'payment_details': {'card_last4': '1234'}
    }
    
    # Try to import and check for errors
    print("Testing lab booking...")
    print(f"Test data: {test_data}")
    
    # Check if the function has any syntax errors
    import inspect
    print(f"Function source checking...")
    
except Exception as e:
    print(f"Error: {type(e).__name__}: {e}")
    traceback.print_exc()
