# Blue Store — Professional Online Store

A complete online store with a Python (Flask) backend and a vanilla JavaScript frontend.

## Features
- 🛒 Shopping cart (stored in the browser session)
- 💳 **Simulated** online checkout (payment form + order confirmation, no real bank connection)
- 🔍 Live search with auto-suggestions
- 🎛️ Advanced filtering: category, price range, minimum rating, in-stock only, sorting
- ❤️ Wishlist
- 🔐 Password-protected admin panel: product management (add/edit/delete), inventory, order viewing, sales stats
- 🎨 Blue and white color theme, fully responsive

## Installation & Setup

```bash
# 1. Create a virtual environment (optional but recommended)
python3 -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate

# 2. Install dependencies (only Flask is required)
pip install -r requirements.txt

# 3. Run the app
python app.py
```

Once running, the following URLs are available:

| Page | URL |
|---|---|
| Store | http://127.0.0.1:5000 |
| Admin login | http://127.0.0.1:5000/admin/login |

### Default admin login credentials
```
Username: admin
Password: admin123
```

⚠️ **Make sure to change these** in `config.py` or via the `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables before any real-world use.

## Project Structure
```
webstore/
├── app.py                 # Main Flask entry point
├── config.py               # Settings (secret key, admin credentials)
├── db.py                   # SQLite database connection (no extra ORM needed)
├── models.py                # Converts DB rows to dict/JSON
├── seed.py                  # Sample seed data (14 demo products)
├── requirements.txt
├── routes/
│   ├── store.py             # Main storefront page
│   ├── api.py                # Public API: products, cart, wishlist, checkout
│   └── admin.py               # Admin login + product/order management API
├── templates/                # HTML pages (Jinja2)
├── static/css, static/js      # Frontend styles and logic
└── instance/store.db          # SQLite database (created automatically)
```

## Important Notes About Online Payments
The checkout flow in this project is **fully simulated** so it can be tested without a real merchant account.
To connect it to a real payment gateway (e.g. Stripe, PayPal, or a local provider):
1. Create a merchant/seller account with the gateway and obtain an API key (Merchant ID).
2. In the `checkout` function inside `routes/api.py`, instead of recording the order directly, first redirect the user to the real gateway's payment page.
3. After a successful payment, the gateway redirects the user back to a callback URL in this app; verify the transaction there and then record the order.

## Suggested Next Steps
- User accounts and customer login (the cart/wishlist is currently only stored per-browser)
- Real image uploads for products
- Order confirmation emails/SMS
- Multi-select category filtering (currently only one category can be selected at a time)
