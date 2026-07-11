const el = (sel) => document.querySelector(sel);
const els = (sel) => Array.from(document.querySelectorAll(sel));

function formatPrice(n) {
  return Number(n).toLocaleString("en-US");
}

async function api(url, options = {}) {
  const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function toast(msg) {
  const t = el("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => t.classList.remove("show"), 2200);
}

// ------------------------------------------------------------------
// Panel navigation
// ------------------------------------------------------------------
function switchPanel(name) {
  els(".admin-panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === name));
  els(".admin-nav-item[data-nav]").forEach((n) => n.classList.toggle("active", n.dataset.nav === name));
  if (name === "products") loadProductsTable();
  if (name === "orders") loadOrdersTable();
}

// ------------------------------------------------------------------
// Dashboard stats
// ------------------------------------------------------------------
async function loadStats() {
  const stats = await api("/admin/api/stats");
  el("#statOrders").textContent = stats.total_orders.toLocaleString("en-US");
  el("#statRevenue").textContent = formatPrice(stats.total_revenue) + " Toman";
  el("#statProducts").textContent = stats.total_products.toLocaleString("en-US");
  el("#statLowStock").textContent = stats.low_stock.toLocaleString("en-US");
}

// ------------------------------------------------------------------
// Product management
// ------------------------------------------------------------------
async function loadProductsTable() {
  const products = await api("/admin/api/products");
  const tbody = el("#productsTableBody");

  if (products.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--ink-light);padding:24px;">No products yet</td></tr>`;
    return;
  }

  tbody.innerHTML = products
    .map((p) => {
      let stockLabel = `<span class="badge-ok">${p.stock.toLocaleString("en-US")}</span>`;
      if (p.stock === 0) stockLabel = `<span class="badge-out">Out of stock</span>`;
      else if (p.stock <= 5) stockLabel = `<span class="badge-low">${p.stock.toLocaleString("en-US")} (Low)</span>`;

      return `
      <tr>
        <td>${p.name}</td>
        <td>${p.category}</td>
        <td>${formatPrice(p.price)}</td>
        <td>${stockLabel}</td>
        <td>${p.rating.toLocaleString("en-US")}</td>
        <td>
          <div class="row-actions">
            <button class="action-edit" data-edit='${JSON.stringify(p)}'>Edit</button>
            <button class="action-delete" data-delete="${p.id}">Delete</button>
          </div>
        </td>
      </tr>`;
    })
    .join("");

  els("[data-edit]").forEach((b) => b.addEventListener("click", () => openProductModal(JSON.parse(b.dataset.edit))));
  els("[data-delete]").forEach((b) => b.addEventListener("click", () => deleteProduct(Number(b.dataset.delete))));
}

function openProductModal(product = null) {
  el("#productModalTitle").textContent = product ? "Edit Product" : "Add New Product";
  el("#productId").value = product ? product.id : "";
  el("#pName").value = product ? product.name : "";
  el("#pDescription").value = product ? product.description : "";
  el("#pCategory").value = product ? product.category : "";
  el("#pPrice").value = product ? product.price : "";
  el("#pStock").value = product ? product.stock : "";
  el("#pRating").value = product ? product.rating : 4.5;
  el("#pColor").value = product ? product.color : "blue";
  el("#productModal").classList.add("open");
}

function closeProductModal() {
  el("#productModal").classList.remove("open");
}

async function saveProduct(e) {
  e.preventDefault();
  const id = el("#productId").value;
  const payload = {
    name: el("#pName").value.trim(),
    description: el("#pDescription").value.trim(),
    category: el("#pCategory").value.trim(),
    price: Number(el("#pPrice").value),
    stock: Number(el("#pStock").value),
    rating: Number(el("#pRating").value),
    color: el("#pColor").value,
  };

  try {
    if (id) {
      await api(`/admin/api/products/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      toast("Product updated");
    } else {
      await api("/admin/api/products", { method: "POST", body: JSON.stringify(payload) });
      toast("New product added");
    }
    closeProductModal();
    await loadProductsTable();
    await loadStats();
  } catch (err) {
    toast(err.message);
  }
}

async function deleteProduct(id) {
  if (!confirm("Are you sure you want to delete this product?")) return;
  await api(`/admin/api/products/${id}`, { method: "DELETE" });
  toast("Product deleted");
  await loadProductsTable();
  await loadStats();
}

// ------------------------------------------------------------------
// Orders
// ------------------------------------------------------------------
async function loadOrdersTable() {
  const orders = await api("/admin/api/orders");
  const tbody = el("#ordersTableBody");

  if (orders.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--ink-light);padding:24px;">No orders yet</td></tr>`;
    return;
  }

  tbody.innerHTML = orders
    .map((o) => {
      const itemsList = o.items.map((it) => `${it.product_name} × ${it.quantity.toLocaleString("en-US")}`).join(", ");
      return `
      <tr>
        <td>#${o.id.toLocaleString("en-US")}</td>
        <td>${o.customer_name}<br><span style="color:var(--ink-light);font-size:11px;">${o.customer_phone}</span></td>
        <td style="max-width:260px;">${itemsList}</td>
        <td>${formatPrice(o.total_price)} Toman</td>
        <td>${o.created_at}</td>
      </tr>`;
    })
    .join("");
}

// ------------------------------------------------------------------
// Startup
// ------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  loadStats();
  switchPanel("products");

  els(".admin-nav-item[data-nav]").forEach((n) => n.addEventListener("click", () => switchPanel(n.dataset.nav)));
  el("#addProductBtn").addEventListener("click", () => openProductModal(null));
  el("#productForm").addEventListener("submit", saveProduct);
  el("#closeProductModal").addEventListener("click", closeProductModal);
  el("#productModal").addEventListener("click", (e) => {
    if (e.target.id === "productModal") closeProductModal();
  });
});
