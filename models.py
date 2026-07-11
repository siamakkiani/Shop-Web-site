def row_to_product(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "category": row["category"],
        "price": row["price"],
        "stock": row["stock"],
        "rating": row["rating"],
        "color": row["color"],
    }


def row_to_order_item(row):
    return {
        "product_id": row["product_id"],
        "product_name": row["product_name"],
        "quantity": row["quantity"],
        "unit_price": row["unit_price"],
    }


def row_to_order(row, items):
    return {
        "id": row["id"],
        "customer_name": row["customer_name"],
        "customer_phone": row["customer_phone"],
        "customer_address": row["customer_address"],
        "total_price": row["total_price"],
        "status": row["status"],
        "created_at": row["created_at"],
        "items": items,
    }
