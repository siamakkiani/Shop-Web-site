from functools import wraps

from flask import (Blueprint, current_app, jsonify, redirect, render_template,
                    request, session, url_for)

from db import get_db
from models import row_to_order_item, row_to_product

admin_bp = Blueprint("admin", __name__, url_prefix="/admin")


def login_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if not session.get("is_admin"):
            return redirect(url_for("admin.login"))
        return f(*args, **kwargs)
    return wrapper


def api_login_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if not session.get("is_admin"):
            return jsonify({"error": "Unauthorized — please log in"}), 401
        return f(*args, **kwargs)
    return wrapper


# ---------------------------------------------------------------
# Login / Logout
# ---------------------------------------------------------------
@admin_bp.route("/login", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        username = request.form.get("username", "")
        password = request.form.get("password", "")
        if username == current_app.config["ADMIN_USERNAME"] and password == current_app.config["ADMIN_PASSWORD"]:
            session["is_admin"] = True
            return redirect(url_for("admin.dashboard"))
        error = "Incorrect username or password"
    return render_template("admin_login.html", error=error)


@admin_bp.route("/logout")
def logout():
    session.pop("is_admin", None)
    return redirect(url_for("admin.login"))


@admin_bp.route("/")
@login_required
def dashboard():
    return render_template("admin_dashboard.html")


# ---------------------------------------------------------------
# Product management API (login required)
# ---------------------------------------------------------------
@admin_bp.route("/api/products", methods=["GET"])
@api_login_required
def admin_list_products():
    conn = get_db()
    rows = conn.execute("SELECT * FROM product ORDER BY id DESC").fetchall()
    conn.close()
    return jsonify([row_to_product(r) for r in rows])


@admin_bp.route("/api/products", methods=["POST"])
@api_login_required
def admin_create_product():
    data = request.get_json(force=True)
    try:
        name = data["name"]
        category = data["category"]
        price = int(data["price"])
        stock = int(data.get("stock", 0))
        rating = float(data.get("rating", 4.5))
        description = data.get("description", "")
        color = data.get("color", "blue")
    except (KeyError, ValueError):
        return jsonify({"error": "Incomplete or invalid product data"}), 400

    conn = get_db()
    cur = conn.execute(
        """INSERT INTO product (name, description, category, price, stock, rating, color)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (name, description, category, price, stock, rating, color),
    )
    conn.commit()
    new_row = conn.execute("SELECT * FROM product WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return jsonify(row_to_product(new_row)), 201


@admin_bp.route("/api/products/<int:pid>", methods=["PUT"])
@api_login_required
def admin_update_product(pid):
    conn = get_db()
    row = conn.execute("SELECT * FROM product WHERE id = ?", (pid,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Product not found"}), 404

    data = request.get_json(force=True)
    fields = {
        "name": data.get("name", row["name"]),
        "description": data.get("description", row["description"]),
        "category": data.get("category", row["category"]),
        "price": int(data.get("price", row["price"])),
        "stock": int(data.get("stock", row["stock"])),
        "rating": float(data.get("rating", row["rating"])),
        "color": data.get("color", row["color"]),
    }
    conn.execute(
        """UPDATE product SET name=?, description=?, category=?, price=?, stock=?, rating=?, color=?
           WHERE id=?""",
        (*fields.values(), pid),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM product WHERE id = ?", (pid,)).fetchone()
    conn.close()
    return jsonify(row_to_product(updated))


@admin_bp.route("/api/products/<int:pid>", methods=["DELETE"])
@api_login_required
def admin_delete_product(pid):
    conn = get_db()
    conn.execute("DELETE FROM product WHERE id = ?", (pid,))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})


# ---------------------------------------------------------------
# Orders and dashboard stats API
# ---------------------------------------------------------------
@admin_bp.route("/api/orders", methods=["GET"])
@api_login_required
def admin_list_orders():
    conn = get_db()
    orders = conn.execute("SELECT * FROM customer_order ORDER BY created_at DESC").fetchall()
    result = []
    for o in orders:
        items = conn.execute("SELECT * FROM order_item WHERE order_id = ?", (o["id"],)).fetchall()
        result.append({
            "id": o["id"],
            "customer_name": o["customer_name"],
            "customer_phone": o["customer_phone"],
            "customer_address": o["customer_address"],
            "total_price": o["total_price"],
            "status": o["status"],
            "created_at": o["created_at"],
            "items": [row_to_order_item(it) for it in items],
        })
    conn.close()
    return jsonify(result)


@admin_bp.route("/api/stats", methods=["GET"])
@api_login_required
def admin_stats():
    conn = get_db()
    total_orders = conn.execute("SELECT COUNT(*) AS c FROM customer_order").fetchone()["c"]
    total_revenue = conn.execute("SELECT COALESCE(SUM(total_price), 0) AS s FROM customer_order").fetchone()["s"]
    low_stock = conn.execute("SELECT COUNT(*) AS c FROM product WHERE stock <= 5").fetchone()["c"]
    total_products = conn.execute("SELECT COUNT(*) AS c FROM product").fetchone()["c"]
    conn.close()
    return jsonify({
        "total_orders": total_orders,
        "total_revenue": total_revenue,
        "low_stock": low_stock,
        "total_products": total_products,
    })
