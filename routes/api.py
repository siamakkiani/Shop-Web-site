from flask import Blueprint, jsonify, request, session

from db import get_db
from models import row_to_product

api_bp = Blueprint("api", __name__, url_prefix="/api")


# ---------------------------------------------------------------
# Products, live search, and advanced filtering
# ---------------------------------------------------------------
@api_bp.route("/categories")
def categories():
    conn = get_db()
    rows = conn.execute("SELECT DISTINCT category FROM product ORDER BY category").fetchall()
    conn.close()
    return jsonify([r["category"] for r in rows])


@api_bp.route("/products")
def list_products():
    search = request.args.get("search", "").strip()
    category = request.args.get("category", "").strip()
    min_price = request.args.get("min_price", type=int)
    max_price = request.args.get("max_price", type=int)
    min_rating = request.args.get("min_rating", type=float)
    in_stock = request.args.get("in_stock")
    sort = request.args.get("sort", "newest")

    where, params = [], []
    if search:
        where.append("(name LIKE ? OR description LIKE ?)")
        params += [f"%{search}%", f"%{search}%"]
    if category:
        where.append("category = ?")
        params.append(category)
    if min_price is not None:
        where.append("price >= ?")
        params.append(min_price)
    if max_price is not None:
        where.append("price <= ?")
        params.append(max_price)
    if min_rating is not None:
        where.append("rating >= ?")
        params.append(min_rating)
    if in_stock == "1":
        where.append("stock > 0")

    sql = "SELECT * FROM product"
    if where:
        sql += " WHERE " + " AND ".join(where)

    order_map = {"price_asc": "price ASC", "price_desc": "price DESC", "rating": "rating DESC"}
    sql += " ORDER BY " + order_map.get(sort, "id DESC")

    conn = get_db()
    rows = conn.execute(sql, params).fetchall()
    conn.close()
    return jsonify([row_to_product(r) for r in rows])


@api_bp.route("/products/<int:pid>")
def get_product(pid):
    conn = get_db()
    row = conn.execute("SELECT * FROM product WHERE id = ?", (pid,)).fetchone()
    conn.close()
    if not row:
        return jsonify({"error": "Product not found"}), 404
    return jsonify(row_to_product(row))


def _get_product_row(conn, pid):
    return conn.execute("SELECT * FROM product WHERE id = ?", (pid,)).fetchone()


# ---------------------------------------------------------------
# Shopping cart (stored in browser session)
# ---------------------------------------------------------------
def _cart():
    return session.setdefault("cart", {})


@api_bp.route("/cart", methods=["GET"])
def get_cart():
    cart = _cart()
    conn = get_db()
    items, total = [], 0
    for pid_str, qty in list(cart.items()):
        row = _get_product_row(conn, int(pid_str))
        if not row:
            cart.pop(pid_str, None)
            continue
        p = row_to_product(row)
        subtotal = p["price"] * qty
        total += subtotal
        items.append({"product": p, "quantity": qty, "subtotal": subtotal})
    conn.close()
    session.modified = True
    return jsonify({"items": items, "total": total, "count": sum(cart.values())})


@api_bp.route("/cart", methods=["POST"])
def add_to_cart():
    data = request.get_json(force=True)
    pid = str(data.get("product_id"))
    qty = int(data.get("quantity", 1))

    conn = get_db()
    row = _get_product_row(conn, int(pid))
    if not row:
        conn.close()
        return jsonify({"error": "Product not found"}), 404

    cart = _cart()
    new_qty = cart.get(pid, 0) + qty
    if new_qty > row["stock"]:
        conn.close()
        return jsonify({"error": "Not enough stock available"}), 400

    cart[pid] = new_qty
    session["cart"] = cart
    session.modified = True
    conn.close()
    return jsonify({"ok": True})


@api_bp.route("/cart/<int:pid>", methods=["PUT"])
def update_cart(pid):
    data = request.get_json(force=True)
    qty = int(data.get("quantity", 1))
    cart = _cart()

    conn = get_db()
    row = _get_product_row(conn, pid)

    if qty <= 0:
        cart.pop(str(pid), None)
    else:
        if row and qty > row["stock"]:
            conn.close()
            return jsonify({"error": "Not enough stock available"}), 400
        cart[str(pid)] = qty

    conn.close()
    session["cart"] = cart
    session.modified = True
    return jsonify({"ok": True})


@api_bp.route("/cart/<int:pid>", methods=["DELETE"])
def remove_from_cart(pid):
    cart = _cart()
    cart.pop(str(pid), None)
    session["cart"] = cart
    session.modified = True
    return jsonify({"ok": True})


# ---------------------------------------------------------------
# Wishlist
# ---------------------------------------------------------------
@api_bp.route("/wishlist", methods=["GET"])
def get_wishlist():
    ids = session.get("wishlist", [])
    if not ids:
        return jsonify([])
    conn = get_db()
    placeholders = ",".join("?" * len(ids))
    rows = conn.execute(f"SELECT * FROM product WHERE id IN ({placeholders})", ids).fetchall()
    conn.close()
    return jsonify([row_to_product(r) for r in rows])


@api_bp.route("/wishlist/<int:pid>", methods=["POST"])
def toggle_wishlist(pid):
    wl = session.get("wishlist", [])
    if pid in wl:
        wl.remove(pid)
        active = False
    else:
        wl.append(pid)
        active = True
    session["wishlist"] = wl
    session.modified = True
    return jsonify({"ok": True, "active": active})


# ---------------------------------------------------------------
# Checkout — simulated (no real connection to a payment gateway)
# ---------------------------------------------------------------
@api_bp.route("/checkout", methods=["POST"])
def checkout():
    data = request.get_json(force=True)
    cart = session.get("cart", {})
    if not cart:
        return jsonify({"error": "Cart is empty"}), 400

    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()
    address = (data.get("address") or "").strip()
    card_number = (data.get("card_number") or "").replace(" ", "")

    if not name or not phone or not address:
        return jsonify({"error": "Please fill in all shipping information"}), 400
    if len(card_number) < 12 or not card_number.isdigit():
        return jsonify({"error": "Invalid card number (this is a simulated payment for demo purposes)"}), 400

    conn = get_db()
    order_items, total = [], 0
    for pid_str, qty in cart.items():
        row = _get_product_row(conn, int(pid_str))
        if not row or row["stock"] < qty:
            label = row["name"] if row else "Deleted product"
            conn.close()
            return jsonify({"error": f"Not enough stock for \"{label}\""}), 400
        order_items.append((row, qty))
        total += row["price"] * qty

    cur = conn.execute(
        """INSERT INTO customer_order (customer_name, customer_phone, customer_address, total_price, status)
           VALUES (?, ?, ?, ?, 'paid')""",
        (name, phone, address, total),
    )
    order_id = cur.lastrowid

    for row, qty in order_items:
        conn.execute("UPDATE product SET stock = stock - ? WHERE id = ?", (qty, row["id"]))
        conn.execute(
            """INSERT INTO order_item (order_id, product_id, product_name, quantity, unit_price)
               VALUES (?, ?, ?, ?, ?)""",
            (order_id, row["id"], row["name"], qty, row["price"]),
        )

    conn.commit()
    conn.close()

    session["cart"] = {}
    session.modified = True
    return jsonify({"ok": True, "order_id": order_id, "total": total})
