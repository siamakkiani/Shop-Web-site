// ------------------------------------------------------------------
// Global application state
// ------------------------------------------------------------------
const state = {
  products: [],
  categories: [],
  wishlistIds: new Set(),
  filters: { search: "", category: "", min_price: "", max_price: "", min_rating: "", in_stock: false, sort: "newest" },
};

const el = (sel) => document.querySelector(sel);
const els = (sel) => Array.from(document.querySelectorAll(sel));

function formatPrice(n) {
  return Number(n).toLocaleString("en-US");
}

function toast(msg) {
  const t = el("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => t.classList.remove("show"), 2200);
}

// ------------------------------------------------------------------
// API requests
// ------------------------------------------------------------------
async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

// ------------------------------------------------------------------
// Initial load
// ------------------------------------------------------------------
async function init() {
  await loadCategories();
  await loadWishlist();
  await loadProducts();
  await refreshCartBadge();
  bindEvents();
}

async function loadCategories() {
  state.categories = await api("/api/categories");
  const wrap = el("#categoryFilters");
  wrap.innerHTML = state.categories
    .map(
      (c) => `
      <label class="check-row">
        <input type="checkbox" value="${c}" class="category-checkbox" />
        <span>${c}</span>
      </label>`
    )
    .join("");
}

async function loadWishlist() {
  const items = await api("/api/wishlist");
  state.wishlistIds = new Set(items.map((p) => p.id));
  el("#wishlistCount").textContent = state.wishlistIds.size;
}

function buildQuery() {
  const f = state.filters;
  const params = new URLSearchParams();
  if (f.search) params.set("search", f.search);
  if (f.category) params.set("category", f.category);
  if (f.min_price) params.set("min_price", f.min_price);
  if (f.max_price) params.set("max_price", f.max_price);
  if (f.min_rating) params.set("min_rating", f.min_rating);
  if (f.in_stock) params.set("in_stock", "1");
  if (f.sort) params.set("sort", f.sort);
  return params.toString();
}

async function loadProducts() {
  const grid = el("#productGrid");
  grid.innerHTML = `<div class="empty-state">Loading products...</div>`;
  const products = await api(`/api/products?${buildQuery()}`);
  state.products = products;
  renderProducts();
}

function stockBadge(stock) {
  if (stock <= 0) return `<span class="stock-badge out">Out of stock</span>`;
  if (stock <= 5) return `<span class="stock-badge low">Only ${stock.toLocaleString("en-US")} left</span>`;
  return `<span class="stock-badge in">In stock</span>`;
}

function renderProducts() {
  const grid = el("#productGrid");
  el("#resultCount").textContent = `${state.products.length.toLocaleString("en-US")} products found`;

  if (state.products.length === 0) {
    grid.innerHTML = `<div class="empty-state">No products match these filters. Try changing them.</div>`;
    return;
  }

  grid.innerHTML = state.products
    .map((p) => {
      const wished = state.wishlistIds.has(p.id);
      const initials = p.name.trim().charAt(0);
      return `
      <div class="product-card" data-id="${p.id}">
        <button class="wish-btn ${wished ? "active" : ""}" data-wish="${p.id}" aria-label="Wishlist">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="${wished ? "#DC2626" : "none"}" stroke="${wished ? "#DC2626" : "#64748B"}" stroke-width="2">
            <path d="M12 21s-7.5-4.6-10-9.3C.4 8.2 2 4.5 5.7 4c2-.3 3.9.7 5 2.3C11.8 4.7 13.7 3.7 15.7 4c3.7.5 5.3 4.2 3.7 7.7C19.5 16.4 12 21 12 21z"/>
          </svg>
        </button>
        <div class="product-thumb ${p.color}">${initials}</div>
        <span class="product-category">${p.category}</span>
        <h3 class="product-name">${p.name}</h3>
        <div class="product-rating">★ ${p.rating.toLocaleString("en-US")}</div>
        ${stockBadge(p.stock)}
        <div class="product-footer">
          <span class="product-price">${formatPrice(p.price)} Toman</span>
        </div>
        <button class="btn btn-primary btn-block" data-add="${p.id}" ${p.stock <= 0 ? "disabled" : ""}>
          ${p.stock <= 0 ? "Out of stock" : "Add to Cart"}
        </button>
      </div>`;
    })
    .join("");

  els("[data-wish]").forEach((btn) => btn.addEventListener("click", () => toggleWishlist(Number(btn.dataset.wish))));
  els("[data-add]").forEach((btn) => btn.addEventListener("click", () => addToCart(Number(btn.dataset.add))));
}

// ------------------------------------------------------------------
// Live search with debounce
// ------------------------------------------------------------------
let searchTimer = null;
function handleSearchInput(e) {
  const val = e.target.value.trim();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    if (!val) {
      el("#searchSuggestions").classList.remove("open");
      return;
    }
    const results = await api(`/api/products?search=${encodeURIComponent(val)}`);
    renderSuggestions(results.slice(0, 6));
  }, 280);
}

function renderSuggestions(results) {
  const box = el("#searchSuggestions");
  if (results.length === 0) {
    box.innerHTML = `<div class="suggestion-empty">No results found</div>`;
  } else {
    box.innerHTML = results
      .map(
        (p) => `
        <div class="suggestion-item" data-goto="${p.id}">
          <span class="suggestion-name">${p.name}</span>
          <span class="suggestion-price">${formatPrice(p.price)} Toman</span>
        </div>`
      )
      .join("");
  }
  box.classList.add("open");
  els("[data-goto]").forEach((item) =>
    item.addEventListener("click", () => applySearchFromSuggestion(item.dataset.goto))
  );
}

async function applySearchFromSuggestion(id) {
  const box = el("#searchSuggestions");
  box.classList.remove("open");
  const product = await api(`/api/products/${id}`);
  state.filters.search = product.name;
  el("#searchInput").value = product.name;
  await loadProducts();
}

// ------------------------------------------------------------------
// Shopping cart
// ------------------------------------------------------------------
async function addToCart(id) {
  try {
    await api("/api/cart", { method: "POST", body: JSON.stringify({ product_id: id, quantity: 1 }) });
    toast("Added to cart");
    await refreshCartBadge();
  } catch (err) {
    toast(err.message);
  }
}

async function refreshCartBadge() {
  const cart = await api("/api/cart");
  el("#cartCount").textContent = cart.count || 0;
  return cart;
}

async function renderCartDrawer() {
  const body = el("#cartBody");
  const cart = await refreshCartBadge();

  if (cart.items.length === 0) {
    body.innerHTML = `<div class="empty-state">Your cart is empty</div>`;
    el("#cartFooter").innerHTML = "";
    return;
  }

  body.innerHTML = cart.items
    .map(
      (item) => `
      <div class="cart-item" data-cart-id="${item.product.id}">
        <div class="cart-item-thumb ${item.product.color}">${item.product.name.charAt(0)}</div>
        <div class="cart-item-info">
          <div class="cart-item-name">${item.product.name}</div>
          <div class="cart-item-price">${formatPrice(item.product.price)} Toman</div>
          <div class="qty-stepper">
            <button data-qty-minus="${item.product.id}">−</button>
            <span>${item.quantity.toLocaleString("en-US")}</span>
            <button data-qty-plus="${item.product.id}">+</button>
            <button class="remove-btn" data-remove="${item.product.id}" style="margin-right:auto;">Remove</button>
          </div>
        </div>
      </div>`
    )
    .join("");

  el("#cartFooter").innerHTML = `
    <div class="cart-total-row"><span>Total</span><span>${formatPrice(cart.total)} Toman</span></div>
    <button class="btn btn-primary btn-block" id="goCheckout">Proceed to Checkout</button>
  `;

  els("[data-qty-plus]").forEach((b) => b.addEventListener("click", () => changeQty(Number(b.dataset.qtyPlus), 1)));
  els("[data-qty-minus]").forEach((b) => b.addEventListener("click", () => changeQty(Number(b.dataset.qtyMinus), -1)));
  els("[data-remove]").forEach((b) => b.addEventListener("click", () => removeFromCart(Number(b.dataset.remove))));
  const checkoutBtn = el("#goCheckout");
  if (checkoutBtn) checkoutBtn.addEventListener("click", openCheckout);
}

async function changeQty(id, delta) {
  const cart = await api("/api/cart");
  const current = cart.items.find((i) => i.product.id === id);
  const newQty = (current ? current.quantity : 0) + delta;
  try {
    await api(`/api/cart/${id}`, { method: "PUT", body: JSON.stringify({ quantity: newQty }) });
    await renderCartDrawer();
    await loadProducts();
  } catch (err) {
    toast(err.message);
  }
}

async function removeFromCart(id) {
  await api(`/api/cart/${id}`, { method: "DELETE" });
  await renderCartDrawer();
}

// ------------------------------------------------------------------
// Wishlist
// ------------------------------------------------------------------
async function toggleWishlist(id) {
  const res = await api(`/api/wishlist/${id}`, { method: "POST" });
  if (res.active) state.wishlistIds.add(id);
  else state.wishlistIds.delete(id);
  el("#wishlistCount").textContent = state.wishlistIds.size;
  renderProducts();
  toast(res.active ? "Added to wishlist" : "Removed from wishlist");
}

async function renderWishlistDrawer() {
  const body = el("#wishlistBody");
  const items = await api("/api/wishlist");
  if (items.length === 0) {
    body.innerHTML = `<div class="empty-state">Your wishlist is empty</div>`;
    return;
  }
  body.innerHTML = items
    .map(
      (p) => `
      <div class="wishlist-item" data-id="${p.id}">
        <div class="cart-item-thumb ${p.color}">${p.name.charAt(0)}</div>
        <div class="cart-item-info">
          <div class="cart-item-name">${p.name}</div>
          <div class="cart-item-price">${formatPrice(p.price)} Toman</div>
        </div>
        <button class="btn btn-outline btn-sm" data-wl-add="${p.id}" ${p.stock <= 0 ? "disabled" : ""}>Add to Cart</button>
        <button class="remove-btn" data-wl-remove="${p.id}">Remove</button>
      </div>`
    )
    .join("");

  els("[data-wl-add]").forEach((b) => b.addEventListener("click", () => addToCart(Number(b.dataset.wlAdd))));
  els("[data-wl-remove]").forEach((b) =>
    b.addEventListener("click", async () => {
      await toggleWishlist(Number(b.dataset.wlRemove));
      await renderWishlistDrawer();
    })
  );
}

// ------------------------------------------------------------------
// Checkout (simulated)
// ------------------------------------------------------------------
function openCheckout() {
  closeDrawer("cart");
  el("#checkoutModal").classList.add("open");
  el("#checkoutForm").style.display = "block";
  el("#successScreen").style.display = "none";
  el("#checkoutError").classList.remove("show");
}

function closeCheckout() {
  el("#checkoutModal").classList.remove("open");
}

async function submitCheckout(e) {
  e.preventDefault();
  const errBox = el("#checkoutError");
  errBox.classList.remove("show");

  const payload = {
    name: el("#custName").value.trim(),
    phone: el("#custPhone").value.trim(),
    address: el("#custAddress").value.trim(),
    card_number: el("#custCard").value.trim(),
  };

  const submitBtn = el("#checkoutSubmit");
  submitBtn.disabled = true;
  submitBtn.innerHTML = `<span class="spinner"></span> Processing payment...`;

  try {
    // Simulate payment processing time
    await new Promise((r) => setTimeout(r, 1100));
    const res = await api("/api/checkout", { method: "POST", body: JSON.stringify(payload) });

    el("#checkoutForm").style.display = "none";
    el("#successScreen").style.display = "block";
    el("#orderNumber").textContent = `#${res.order_id.toLocaleString("en-US")}`;
    el("#orderTotal").textContent = `${formatPrice(res.total)} Toman`;

    await refreshCartBadge();
    await loadProducts();
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.add("show");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = "Pay &amp; Place Order";
  }
}

// ------------------------------------------------------------------
// Drawer open/close
// ------------------------------------------------------------------
function openDrawer(name) {
  el(`#${name}Drawer`).classList.add("open");
  el("#drawerOverlay").classList.add("open");
  if (name === "cart") renderCartDrawer();
  if (name === "wishlist") renderWishlistDrawer();
}
function closeDrawer(name) {
  el(`#${name}Drawer`).classList.remove("open");
  if (!el("#cartDrawer").classList.contains("open") && !el("#wishlistDrawer").classList.contains("open")) {
    el("#drawerOverlay").classList.remove("open");
  }
}
function closeAllDrawers() {
  el("#cartDrawer").classList.remove("open");
  el("#wishlistDrawer").classList.remove("open");
  el("#drawerOverlay").classList.remove("open");
}

// ------------------------------------------------------------------
// Event bindings
// ------------------------------------------------------------------
function bindEvents() {
  el("#searchInput").addEventListener("input", handleSearchInput);
  el("#searchInput").addEventListener("focus", () => {
    if (el("#searchInput").value.trim()) el("#searchSuggestions").classList.add("open");
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) el("#searchSuggestions").classList.remove("open");
  });

  el("#searchForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    state.filters.search = el("#searchInput").value.trim();
    el("#searchSuggestions").classList.remove("open");
    await loadProducts();
  });

  el("#categoryFilters").addEventListener("change", async () => {
    const checked = els(".category-checkbox:checked").map((c) => c.value);
    // Only one category can be selected in this simple version (the last one checked)
    state.filters.category = checked.length ? checked[checked.length - 1] : "";
    els(".category-checkbox").forEach((c) => (c.checked = c.value === state.filters.category));
    await loadProducts();
  });

  el("#minPrice").addEventListener("change", async (e) => {
    state.filters.min_price = e.target.value;
    await loadProducts();
  });
  el("#maxPrice").addEventListener("change", async (e) => {
    state.filters.max_price = e.target.value;
    await loadProducts();
  });
  el("#minRating").addEventListener("change", async (e) => {
    state.filters.min_rating = e.target.value;
    await loadProducts();
  });
  el("#inStockOnly").addEventListener("change", async (e) => {
    state.filters.in_stock = e.target.checked;
    await loadProducts();
  });
  el("#sortSelect").addEventListener("change", async (e) => {
    state.filters.sort = e.target.value;
    await loadProducts();
  });
  el("#clearFilters").addEventListener("click", async () => {
    state.filters = { search: "", category: "", min_price: "", max_price: "", min_rating: "", in_stock: false, sort: "newest" };
    el("#searchInput").value = "";
    el("#minPrice").value = "";
    el("#maxPrice").value = "";
    el("#minRating").value = "";
    el("#inStockOnly").checked = false;
    el("#sortSelect").value = "newest";
    els(".category-checkbox").forEach((c) => (c.checked = false));
    await loadProducts();
  });

  el("#openCart").addEventListener("click", () => openDrawer("cart"));
  el("#closeCart").addEventListener("click", () => closeDrawer("cart"));
  el("#openWishlist").addEventListener("click", () => openDrawer("wishlist"));
  el("#closeWishlist").addEventListener("click", () => closeDrawer("wishlist"));
  el("#drawerOverlay").addEventListener("click", closeAllDrawers);

  el("#checkoutFormEl").addEventListener("submit", submitCheckout);
  el("#closeCheckout").addEventListener("click", closeCheckout);
  el("#checkoutModal").addEventListener("click", (e) => {
    if (e.target.id === "checkoutModal") closeCheckout();
  });
}

document.addEventListener("DOMContentLoaded", init);
