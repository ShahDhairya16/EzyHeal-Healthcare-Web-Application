# EzyHeal - Smart Pharmacy Application

A full-stack pharmacy and healthcare e-commerce application with user authentication, order management, and hospital appointment booking.

## Features

- **User Authentication**: Registration, Login, and Password Reset with Email OTP
- **Product Catalog**: Browse medicines and lab tests
- **Shopping Cart**: Add items to cart and checkout
- **Order Management**: Create and track orders with multiple payment methods
- **Hospital Appointments**: Book appointments at partner hospitals
- **Responsive Design**: Works on desktop and mobile devices
- **Database Integration**: SQLite database for storing user, order, and appointment data

## Project Structure

```
fsd/
├── index.html          # Main HTML file
├── style.css          # CSS styles
├── script.js          # Frontend JavaScript with API integration
├── app.py             # Flask backend API
├── requirements.txt   # Python dependencies
├── ezyheal.db        # SQLite database (created automatically)
└── README.md         # This file
```

## Setup Instructions

### Prerequisites

- Python 3.7 or higher
- Web browser (Chrome, Firefox, Safari, Edge)

### Installation

1. **Install Python dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

2. **Run the Flask backend server:**
   ```bash
   python app.py
   ```
   
   The API server will start on `http://localhost:5000`

4. **Open the frontend:**
   - Open `index.html` in your web browser
   - Or use a local server (recommended):
     ```bash
     # Using Python's built-in server
     python -m http.server 8000
     ```
     Then open `http://localhost:8000` in your browser

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login user
- `POST /api/auth/send-email-otp` - Send OTP to email for login/registration
- `POST /api/auth/verify-email-otp` - Verify email OTP
- `POST /api/auth/send-unified-otp` - Send OTP to email (only) for general purposes
- `POST /api/auth/verify-unified-otp` - Verify email OTP for general purposes
- `POST /api/auth/reset-password` - Reset password after verifying email OTP

### Orders
- `POST /api/orders/create` - Create a new order
- `GET /api/orders/<user_id>` - Get user's orders
- `GET /api/orders/all` - Get all orders (admin)
- `PUT /api/orders/<order_id>/status` - Update order status

### Hospital Appointments
- `GET /api/hospitals` - Get list of all available hospitals
- `GET /api/hospital-appointments/available-slots` - Get available time slots
- `POST /api/hospital-appointments/book` - Book a new hospital appointment
- `GET /api/hospital-appointments/<user_id>` - Get user's hospital appointments
- `POST /api/hospital-appointments/<appointment_id>/cancel` - Cancel appointment

### Users
- `GET /api/users/<user_id>` - Get user details
- `PUT /api/users/<user_id>` - Update user profile
- `POST /api/users/<user_id>/addresses` - Add user address

### Health Check
- `GET /api/health` - Check API status

## Database Schema

### Users Table
- `id` (INTEGER, PRIMARY KEY)
- `name` (TEXT)
- `email` (TEXT, UNIQUE)
- `phone` (TEXT)
- `password_hash` (TEXT)
- `created_at` (TIMESTAMP)

### Orders Table
- `id` (INTEGER, PRIMARY KEY)
- `user_id` (INTEGER, FOREIGN KEY)
- `items` (TEXT, JSON)
- `total_amount` (REAL)
- `status` (TEXT)
- `created_at` (TIMESTAMP)

## Usage

1. **Register/Login**: Click "Sign In" to create an account or login
2. **Browse Products**: Navigate through medicines and lab tests
3. **Add to Cart**: Click "Add to Cart" on any product
4. **Checkout**: Click "Proceed to Checkout" in the cart sidebar
5. **View Orders**: Orders are stored in the database and can be retrieved via API

## Configuration

### Change API URL

If your backend is running on a different port or host, update the API base URL in `script.js`:

```javascript
const API_BASE_URL = 'http://localhost:5000/api';
```

## Security Notes

- Passwords are hashed using SHA256 (for production, consider using bcrypt)
- CORS is enabled for development (restrict in production)
- Input validation is performed on both frontend and backend

## Development

### Adding New Products

Edit the `medicineData` or `labTests` arrays in `script.js` to add new products.

### Database Management

The database file `ezyheal.db` is created automatically. To reset:
1. Delete `ezyheal.db`
2. Restart the Flask server

### Email Configuration

The application uses **email-based OTP** for authentication. Email credentials are configured directly in `app.py`:

- OTP codes are sent to the user's email address
- Email sending is handled via SMTP (Gmail by default)
- For production, consider using a dedicated email service (SendGrid, AWS SES, etc.)

## Hospital Appointments

### Available Hospitals

The system integrates with the following hospitals in Ahmedabad:

1. **Civil Hospital Ahmedabad**
   - Address: Ellis Bridge, Ahmedabad, Gujarat
   - Phone: +91-79-2754-5454

2. **Smt. Sarojini Devi Charitable Hospital**
   - Address: Opp. Lal Darwaza, Ahmedabad, Gujarat
   - Phone: +91-79-2156-2156

3. **GCS Medical College Hospital**
   - Address: Chandkheda, Ahmedabad, Gujarat
   - Phone: +91-79-2889-8989

4. **Safdarjung Hospital Branch**
   - Address: Mithakhali Six Roads, Ahmedabad, Gujarat
   - Phone: +91-79-2656-5656

### Booking Appointments

1. Navigate to the "Hospital" section from the main menu
2. Select a hospital from the list
3. Choose your preferred date
4. Select an available time slot (9:00 AM, 10:30 AM, 2:00 PM, 4:00 PM)
5. Click "Book Appointment"
6. View your appointments in "My Hospital Appointments"

### Features

- Real-time availability checking
- Prevention of double bookings
- Appointment status tracking
- Cancellation support for scheduled appointments
- Hospital contact information display

## Troubleshooting

- **CORS Errors**: Ensure Flask server is running and CORS is enabled
- **API Connection Failed**: Check if backend is running on port 5000
- **Database Errors**: Delete `ezyheal.db` and restart the server

## License

This project is for educational purposes.

