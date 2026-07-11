from db import get_db

DEMO_PRODUCTS = [
    ("Noise-Cancelling Wireless Headphones", "Excellent sound quality with active noise cancellation and 30-hour battery life", "Electronics", 2450000, 18, 4.7, "blue"),
    ("Smart Sport Watch", "Tracks workouts, heart rate, and phone notifications", "Electronics", 3200000, 9, 4.5, "blue"),
    ("RGB Mechanical Keyboard", "Mechanical switches with adjustable backlighting", "Electronics", 1850000, 25, 4.6, "blue"),
    ("Ergonomic Wireless Mouse", "Ergonomic design suited for long-term use", "Electronics", 690000, 40, 4.4, "white"),
    ("20000mAh Power Bank", "Dual-port fast charging, great for travel", "Electronics", 590000, 30, 4.5, "blue"),
    ("Full HD Webcam", "1080p quality with built-in microphone", "Electronics", 890000, 8, 4.3, "white"),
    ("Waterproof Urban Backpack", "Fits laptops up to 15.6 inches, waterproof fabric", "Bags & Backpacks", 980000, 15, 4.8, "blue"),
    ("Faux Leather Shoulder Bag", "Simple, stylish design for everyday use", "Bags & Backpacks", 750000, 0, 4.3, "white"),
    ("Running Shoes", "Memory foam sole for comfortable running", "Shoes & Apparel", 1450000, 22, 4.6, "blue"),
    ("Men's Rain Jacket", "Waterproof and lightweight, perfect for autumn", "Shoes & Apparel", 1150000, 12, 4.2, "white"),
    ("Casual Sneakers", "Comfortable for everyday use with a simple design", "Shoes & Apparel", 1050000, 5, 4.1, "blue"),
    ("Smart Desk Lamp", "App-controlled with adjustable brightness", "Home Goods", 420000, 17, 4.4, "white"),
    ("Double-Wall Ceramic Mug", "Keeps drinks hot, great for tea and coffee", "Home Goods", 210000, 3, 4.7, "blue"),
    ("Food Storage Container Set", "5-piece leak-proof, microwave-safe set", "Home Goods", 380000, 20, 4.5, "white"),
]


def seed_products():
    conn = get_db()
    conn.executemany(
        """INSERT INTO product (name, description, category, price, stock, rating, color)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        DEMO_PRODUCTS,
    )
    conn.commit()
    conn.close()
