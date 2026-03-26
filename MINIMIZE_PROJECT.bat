@echo off
echo ========================================
echo EzyHeal Project Minimizer
echo ========================================
echo.
echo This will DELETE 37 unnecessary files
echo and keep only 7 essential files.
echo.
echo ESSENTIAL FILES (Will Keep):
echo   - app.py
echo   - index.html
echo   - script.js
echo   - style.css
echo   - requirements.txt
echo   - ezyheal.db
echo   - README.md
echo.
pause
echo.
echo Starting cleanup...
echo.

REM Delete documentation files
del /Q "00_START_HERE.md" 2>nul
del /Q "ACCOUNT_DETECTION_GUIDE.md" 2>nul
del /Q "APPOINTMENT_PAYMENT_CODE_REFERENCE.md" 2>nul
del /Q "APPOINTMENT_PAYMENT_IMPLEMENTATION.md" 2>nul
del /Q "APPOINTMENT_PAYMENT_QUICK_REFERENCE.md" 2>nul
del /Q "APPOINTMENT_PAYMENT_SYSTEM.md" 2>nul
del /Q "APPOINTMENT_PAYMENT_TEST_GUIDE.md" 2>nul
del /Q "DOCUMENTATION_INDEX.md" 2>nul
del /Q "EMAIL_SETUP_GUIDE.md" 2>nul
del /Q "ESSENTIAL_FILES_QUICK_REF.md" 2>nul
del /Q "FILE_INVENTORY.md" 2>nul
del /Q "HOSPITAL_INTEGRATION_GUIDE.md" 2>nul
del /Q "IMPLEMENTATION_CHECKLIST.md" 2>nul
del /Q "IMPLEMENTATION_COMPLETE.md" 2>nul
del /Q "INTEGRATION_SUMMARY.md" 2>nul
del /Q "MERGE_COMPLETION_REPORT.md" 2>nul
del /Q "PROJECT_COMPLETION_SUMMARY.md" 2>nul
del /Q "PROJECT_FILES_GUIDE.md" 2>nul
del /Q "QUICK_REFERENCE.md" 2>nul
del /Q "QUICK_RUN_GUIDE.md" 2>nul
del /Q "QUICK_START.md" 2>nul
del /Q "REGISTRATION_FIX.md" 2>nul
del /Q "SYSTEM_ARCHITECTURE.md" 2>nul
del /Q "TIMESLOT_IMPROVEMENTS.md" 2>nul
del /Q "TIMESLOT_VISUAL_GUIDE.md" 2>nul
del /Q "TIMESLOTS_ERROR_FIX.md" 2>nul
del /Q "README_backup.md" 2>nul

REM Delete utility scripts
del /Q "add_new_medicines.py" 2>nul
del /Q "check_users.py" 2>nul
del /Q "manage_db.py" 2>nul
del /Q "seed_catalog.py" 2>nul
del /Q "test_registration.py" 2>nul

REM Delete deprecated files
del /Q "hospital_appointments.py" 2>nul
del /Q "admin.html" 2>nul

REM Delete other files
del /Q "EzyHeal_API_Collection.json" 2>nul
del /Q "ezyheal.sqbpro" 2>nul
del /Q ".gitignore" 2>nul

REM Delete this guide after cleanup
del /Q "MINIMAL_PROJECT_GUIDE.md" 2>nul

echo.
echo ========================================
echo Cleanup Complete!
echo ========================================
echo.
echo Your project now contains only:
echo   - app.py
echo   - index.html
echo   - script.js
echo   - style.css
echo   - requirements.txt
echo   - ezyheal.db
echo   - README.md
echo   - static/ folder
echo.
echo To run the application:
echo   1. pip install -r requirements.txt
echo   2. python app.py
echo   3. python -m http.server 8000
echo   4. Open http://localhost:8000
echo.
pause
