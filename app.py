from flask import Flask

from config import Config
from db import count_products, init_db


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    from routes.admin import admin_bp
    from routes.api import api_bp
    from routes.store import store_bp

    app.register_blueprint(store_bp)
    app.register_blueprint(api_bp)
    app.register_blueprint(admin_bp)

    init_db()
    if count_products() == 0:
        from seed import seed_products
        seed_products()

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, port=5000)
