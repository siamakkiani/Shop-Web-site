from flask import Blueprint, render_template

store_bp = Blueprint("store", __name__)


@store_bp.route("/")
def index():
    return render_template("index.html")
