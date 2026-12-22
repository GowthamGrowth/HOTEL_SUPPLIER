(function () {
  const apiConfig = window.HotelPosApiConfig;
  let API_URL = "";
  let API_URL_CANDIDATE = "";
  let API_CONFIG_ERROR = "";
  let cart = {};
  let menuItems = [];

  const $ = (id) => document.getElementById(id);

  function configuredApiUrl() {
    const config = window.HOTELPOS_SUPPLIER_CONFIG || {};
    return config.apiUrl || window.API_BASE_URL || window.VITE_API_URL || "";
  }

  function refreshApiUrl() {
    API_URL_CANDIDATE = localStorage.getItem("supplierApiUrl") || configuredApiUrl();
    try {
      API_URL = apiConfig.resolveApiUrl({
        override: localStorage.getItem("supplierApiUrl"),
        configured: configuredApiUrl(),
        location: window.location
      });
      API_CONFIG_ERROR = "";
    } catch (error) {
      API_URL = "";
      API_CONFIG_ERROR = error.message;
    }
    updateApiSettingsDisplay();
  }

  function activeApiUrl() {
    return API_URL || API_URL_CANDIDATE || "not configured";
  }

  function updateApiSettingsDisplay() {
    const value = localStorage.getItem("supplierApiUrl") || API_URL || API_URL_CANDIDATE;
    for (const id of ["loginApiUrl", "settingsApiUrl"]) {
      const input = $(id);
      if (input) input.value = value || "";
    }
    const activeUrl = $("activeApiUrl");
    if (activeUrl) activeUrl.textContent = activeApiUrl();
  }

  refreshApiUrl();

  function showApp(user) {
    if (user && user.name) localStorage.setItem("supplierName", user.name);
    $("loginView").classList.add("hidden");
    $("appView").classList.remove("hidden");
  }

  function clearSupplierSession() {
    localStorage.removeItem("supplierToken");
    localStorage.removeItem("supplierName");
  }

  async function restoreSupplierSession() {
    const token = localStorage.getItem("supplierToken");
    if (!token) return;
    try {
      const response = await api("/api/v1/supplier/auth/session");
      showApp(response.user);
      await initializeApp();
    } catch (error) {
      if (error.status === 401) {
        clearSupplierSession();
        return;
      }
      showApp({ name: localStorage.getItem("supplierName") });
      await initializeApp();
    }
  }

  function toast(message) {
    const element = $("toast");
    element.textContent = message;
    element.classList.add("show");
    setTimeout(() => element.classList.remove("show"), 2400);
  }

  function money(paise) {
    return "₹" + (Number(paise || 0) / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function orderTypeLabel(order) {
    const labels = { dine_in: "Dine-in", parcel: "Parcel", delivery: "Delivery" };
    const label = labels[order.order_type] || order.order_type || "Order";
    if (order.order_type === "dine_in") {
      return order.table_number ? `${label} · Table ${order.table_number}` : `${label} · Table not assigned`;
    }
    return label;
  }

  async function api(path, options = {}) {
    if (API_CONFIG_ERROR) {
      throw new Error(`Cannot reach HotelPOS API at ${activeApiUrl()}: ${API_CONFIG_ERROR}`);
    }
    const token = localStorage.getItem("supplierToken");
    let response;
    try {
      response = await fetch(API_URL + path, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...(options.headers || {})
        }
      });
    } catch {
      throw new Error(`Cannot reach HotelPOS API at ${activeApiUrl()}. Check the API URL and your internet connection.`);
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401) {
        clearSupplierSession();
        $("loginView").classList.remove("hidden");
        $("appView").classList.add("hidden");
      }
      const error = new Error(
        `HotelPOS API at ${activeApiUrl()} returned ${response.status}: ${data?.detail || "Request failed"}`
      );
      error.status = response.status;
      throw error;
    }
    return data;
  }

  $("supplierLogin").addEventListener("click", async () => {
    const username = $("supplierUsername").value.trim();
    const password = $("supplierPassword").value;
    $("loginError").textContent = "";
    try {
      const response = await api("/api/v1/supplier/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password })
      });
      localStorage.setItem("supplierToken", response.session_token);
      localStorage.setItem("supplierName", response.user.name);
      showApp(response.user);
      await initializeApp();
    } catch (error) {
      $("loginError").textContent = error.message;
    }
  });

  $("supplierLogout").addEventListener("click", async () => {
    try {
      await api("/api/v1/supplier/auth/logout", { method: "POST" });
    } catch (error) {
      console.warn("Supplier server logout failed:", error.message);
    }
    clearSupplierSession();
    location.reload();
  });

  const views = {
    newOrder: { id: "newOrderView", title: "New Order", subtitle: "Select items, then review and send your order" },
    orders: { id: "ordersView", title: "My Orders", subtitle: "Review orders submitted from this account" },
    status: { id: "statusView", title: "Live Status", subtitle: "Track active order progress" },
    settings: { id: "settingsView", title: "Settings", subtitle: "Configure the online API connection" }
  };

  document.querySelectorAll(".nav-button[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".nav-button").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      document.querySelectorAll(".view-panel").forEach((panel) => panel.classList.add("hidden"));
      const view = button.dataset.view;
      const selectedView = views[view];
      if (!selectedView) return;
      $(selectedView.id).classList.remove("hidden");
      $("pageTitle").textContent = selectedView.title;
      $("pageSubtitle").textContent = selectedView.subtitle;
      if (view === "orders") loadOrders();
      if (view === "status") loadStatus();
      if (view === "settings") updateApiSettingsDisplay();
    });
  });

  async function saveApiUrl(inputId, messageId) {
    const message = $(messageId);
    message.textContent = "";
    try {
      const normalizedUrl = apiConfig.normalizeApiUrl($(inputId).value, window.location);
      localStorage.setItem("supplierApiUrl", normalizedUrl);
      refreshApiUrl();
      message.textContent = "API URL saved. Checking connection…";
      await checkConnection();
      message.textContent = $("connectionError").textContent || `Connected to ${activeApiUrl()}.`;
    } catch (error) {
      message.textContent = error.message;
    }
  }

  $("saveLoginApiUrl").addEventListener("click", () => saveApiUrl("loginApiUrl", "loginApiMessage"));
  $("saveSettingsApiUrl").addEventListener("click", () => saveApiUrl("settingsApiUrl", "settingsApiMessage"));
  $("resetSettingsApiUrl").addEventListener("click", async () => {
    localStorage.removeItem("supplierApiUrl");
    refreshApiUrl();
    $("settingsApiMessage").textContent = API_CONFIG_ERROR || "Using the deployment API URL.";
    await checkConnection();
    if (!API_CONFIG_ERROR) {
      $("settingsApiMessage").textContent = $("connectionError").textContent || `Connected to ${activeApiUrl()}.`;
    }
  });

  function updateOrderTypeFields() {
    const orderType = $("orderType").value;
    $("addressLabel").classList.toggle("hidden", orderType !== "delivery");
    $("tableLabel").classList.toggle("hidden", orderType !== "dine_in");
    if (orderType === "dine_in") return loadAvailableTables();
  }

  $("orderType").addEventListener("change", updateOrderTypeFields);

  async function initializeApp() {
    await checkConnection();
    await updateOrderTypeFields();
    await loadMenu();
    await loadStatus();
  }

  async function checkConnection() {
    try {
      await api("/api/v1/health");
      $("connectionText").textContent = "Connected";
      $("connectionDot").parentElement.classList.remove("offline");
      $("connectionError").textContent = "";
    } catch (error) {
      $("connectionText").textContent = "Offline";
      $("connectionDot").parentElement.classList.add("offline");
      $("connectionError").textContent = error.message;
    }
  }

  async function loadMenu() {
    try {
      menuItems = await api("/api/v1/supplier/menu");
      await Promise.all(menuItems.map(async (item) => {
        if (!item.has_image) return;
        try {
          const image = await api(`/api/v1/supplier/menu/${encodeURIComponent(item.id)}/image`);
          item.image_data_url = image.data_url;
        } catch (error) {
          console.warn(`Menu image unavailable for ${item.name}:`, error.message);
        }
      }));
      renderMenu();
    } catch (error) {
      $("menuGrid").innerHTML = '<p class="error">Menu unavailable</p>';
    }
  }

  async function loadAvailableTables() {
    const select = $("tableSelect");
    const help = $("tableHelp");
    select.disabled = true;
    select.innerHTML = '<option value="">Loading available tables…</option>';
    help.textContent = "Loading tables from the main POS.";
    try {
      const tables = await api("/api/v1/supplier/tables");
      select.innerHTML = tables.length
        ? '<option value="">Choose an available table</option>' + tables.map((table) => {
            const details = [table.floor_name, `${table.capacity} seats`].filter(Boolean).join(" · ");
            return `<option value="${escapeHtml(table.id)}">${escapeHtml(table.table_number)}${details ? ` — ${escapeHtml(details)}` : ""}</option>`;
          }).join("")
        : '<option value="">No available tables</option>';
      select.disabled = tables.length === 0;
      help.textContent = tables.length
        ? `${tables.length} table${tables.length === 1 ? "" : "s"} available. The selected table is occupied when the order is sent.`
        : "All tables are currently occupied or unavailable.";
    } catch (error) {
      select.innerHTML = '<option value="">Tables unavailable</option>';
      help.textContent = error.message;
    }
  }

  function renderMenu(query = "") {
    const filtered = menuItems.filter((item) =>
      item.name.toLowerCase().includes(query.toLowerCase())
    );
    $("menuGrid").innerHTML = filtered.length
      ? filtered.map((item) => `
          <article class="menu-item" data-item-id="${item.id}">
            ${item.image_data_url
              ? `<img src="${escapeHtml(item.image_data_url)}" alt="${escapeHtml(item.name)}" loading="lazy">`
              : '<div class="menu-placeholder" aria-hidden="true">🍽️</div>'}
            <strong>${escapeHtml(item.name)}</strong>
            <span>${money(item.sale_price)}</span>
          </article>
        `).join("")
      : '<p>No menu items found.</p>';
    document.querySelectorAll(".menu-item").forEach((card) => {
      card.addEventListener("click", () => {
        const item = menuItems.find((entry) => entry.id === card.dataset.itemId);
        if (!cart[item.id]) {
          cart[item.id] = { id: item.id, name: item.name, price: item.sale_price, quantity: 1 };
        } else {
          cart[item.id].quantity += 1;
        }
        renderCart();
      });
    });
  }

  function renderCart() {
    const rows = Object.values(cart);
    $("supplierCart").innerHTML = rows.length
      ? rows.map((item) => `
          <div class="cart-row">
            <div><strong>${escapeHtml(item.name)}</strong><br><small>${money(item.price)}</small></div>
            <div class="qty">
              <button data-cart-action="minus" data-item-id="${item.id}">−</button>
              <strong>${item.quantity}</strong>
              <button data-cart-action="plus" data-item-id="${item.id}">+</button>
            </div>
          </div>
        `).join("")
      : '<p style="color:#6b7280;text-align:center;margin-top:40px">No items selected.</p>';
    $("orderReviewItems").innerHTML = rows.length
      ? rows.map((item) => `
          <div class="review-item">
            <span>${escapeHtml(item.name)} <strong>× ${item.quantity}</strong></span>
            <strong>${money(item.price * item.quantity)}</strong>
          </div>
        `).join("")
      : '<p class="review-empty">No items selected.</p>';
    const total = rows.reduce((sum, item) => sum + item.price * item.quantity, 0);
    $("supplierTotal").textContent = money(total);
    $("reviewTotal").textContent = money(total);
  }

  function showOrderStep(step) {
    const showItems = step === "items";
    $("itemsStep").classList.toggle("hidden", !showItems);
    $("detailsStep").classList.toggle("hidden", showItems);
    document.querySelectorAll("[data-step-indicator]").forEach((indicator) => {
      const current = indicator.dataset.stepIndicator === step;
      indicator.classList.toggle("active", current);
      indicator.classList.toggle("complete", step === "details" && indicator.dataset.stepIndicator === "items");
    });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  renderCart();

  $("nextToDetails").addEventListener("click", () => {
    $("selectionError").textContent = "";
    if (!Object.keys(cart).length) {
      $("selectionError").textContent = "Select at least one menu item before continuing.";
      return;
    }
    showOrderStep("details");
  });

  $("backToItems").addEventListener("click", () => showOrderStep("items"));

  $("supplierCart").addEventListener("click", (event) => {
    const button = event.target.closest("[data-cart-action]");
    if (!button) return;
    const item = cart[button.dataset.itemId];
    if (!item) return;
    item.quantity += button.dataset.cartAction === "plus" ? 1 : -1;
    if (item.quantity <= 0) delete cart[button.dataset.itemId];
    renderCart();
  });

  $("menuSearch").addEventListener("input", (event) => renderMenu(event.target.value));

  $("submitSupplierOrder").addEventListener("click", async () => {
    $("orderError").textContent = "";
    const customerName = $("customerName").value.trim();
    const customerPhone = $("customerPhone").value.trim();
    const items = Object.values(cart).map((item) => ({
      item_id: item.id,
      quantity: item.quantity
    }));
    if (!customerName || !customerPhone) {
      $("orderError").textContent = "Customer name and mobile number are required.";
      return;
    }
    if (!items.length) {
      $("orderError").textContent = "Select at least one menu item.";
      return;
    }
    const orderType = $("orderType").value;
    const tableId = orderType === "dine_in" ? $("tableSelect").value : null;
    if (orderType === "dine_in" && !tableId) {
      $("orderError").textContent = "Select an available table for dine-in.";
      return;
    }
    const body = {
      customer_name: customerName,
      customer_phone: customerPhone,
      order_type: orderType,
      table_id: tableId,
      delivery_address: orderType === "delivery" ? $("deliveryAddress").value.trim() : null,
      note: $("orderNote").value.trim(),
      items
    };
    try {
      await api("/api/v1/supplier/orders", { method: "POST", body: JSON.stringify(body) });
      cart = {};
      renderCart();
      $("customerName").value = "";
      $("customerPhone").value = "";
      $("deliveryAddress").value = "";
      $("orderNote").value = "";
      toast("Order sent to the main POS");
      $("orderType").value = "dine_in";
      await updateOrderTypeFields();
      showOrderStep("items");
    } catch (error) {
      $("orderError").textContent = error.message;
    }
  });

  async function loadOrders() {
    try {
      const orders = await api("/api/v1/supplier/orders");
      $("supplierOrders").innerHTML = orders.length
        ? orders.map((order) => `
            <article class="order-card">
              <div class="order-card-heading">
                <button class="order-customer" data-order-id="${escapeHtml(order.id)}">${escapeHtml(order.customer_name || "Customer")}</button>
                <span class="status ${order.status === "ready" ? "ready" : order.status === "completed" ? "completed" : ""}">${escapeHtml(order.status)}</span>
              </div>
              <p class="order-card-type">${escapeHtml(orderTypeLabel(order))}</p>
              <div class="order-card-footer">
                <div><small>Estimated Total</small><strong>${money(order.estimated_total)}</strong></div>
                <time>${new Date(order.created_at).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</time>
              </div>
            </article>
          `).join("")
        : '<p class="orders-empty">No supplier orders yet.</p>';
    } catch (error) {
      $("supplierOrders").innerHTML = `<p class="orders-error">${escapeHtml(error.message)}</p>`;
    }
  }

  $("supplierOrders").addEventListener("click", async (event) => {
    const link = event.target.closest("[data-order-id]");
    if (!link) return;
    try {
      const order = await api("/api/v1/orders/" + link.dataset.orderId);
      const detailItems = Array.isArray(order.items) ? order.items : [];
      const modal = document.createElement("div");
      modal.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.45);display:grid;place-items:center;z-index:100";
      modal.innerHTML = `
        <article class="card" style="width:min(620px,calc(100% - 32px));max-height:80vh;overflow-y:auto">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h2>Order Details</h2>
            <button id="closeOrderDetail" style="width:36px;height:36px;border:1px solid #e5e7eb;border-radius:8px;background:white">×</button>
          </div>
          <div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
            <p><strong>Customer</strong><br>${escapeHtml(order.customer_name)}</p>
            <p><strong>Order Type</strong><br>${escapeHtml(orderTypeLabel(order))}</p>
            <p><strong>Status</strong><br>${escapeHtml(order.status)}</p>
          </div>
          ${order.delivery_address ? `<p><strong>Address</strong><br>${escapeHtml(order.delivery_address)}</p>` : ""}
          ${order.note ? `<p><strong>Note</strong><br>${escapeHtml(order.note)}</p>` : ""}
          <h3>Items</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
              <tbody>${detailItems.map((item) => `<tr><td>${escapeHtml(item.item_name)}</td><td>${item.quantity}</td><td>${money(item.unit_price)}</td><td>${money(item.line_total)}</td></tr>`).join("")}</tbody>
            </table>
          </div>
        </article>`;
      document.body.appendChild(modal);
      modal.querySelector("#closeOrderDetail").addEventListener("click", () => modal.remove());
      modal.addEventListener("click", (click) => {
        if (click.target === modal) modal.remove();
      });
    } catch (error) {
      toast(error.message);
    }
  });

  async function loadStatus() {
    try {
      const orders = await api("/api/v1/supplier/orders");
      $("statusCards").innerHTML = orders.length
        ? orders.slice(0, 12).map((order) => `
            <article class="status-card">
              <strong>${escapeHtml(order.customer_name || "Customer")}</strong>
              <p>${escapeHtml(orderTypeLabel(order))} · ${new Date(order.created_at).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</p>
              <span class="status ${order.status === "ready" ? "ready" : order.status === "completed" ? "completed" : ""}">${escapeHtml(order.status)}</span>
            </article>
          `).join("")
        : '<p style="color:#6b7280">No active orders.</p>';
    } catch (_) {
      $("statusCards").innerHTML = '<p style="color:#b91c1c">Status unavailable while offline.</p>';
    }
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (character) => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    })[character]);
  }

  setInterval(checkConnection, 15000);
  setInterval(() => {
    if (!$("appView").classList.contains("hidden") && !$("ordersView").classList.contains("hidden")) loadOrders();
    if (!$("appView").classList.contains("hidden") && !$("statusView").classList.contains("hidden")) loadStatus();
  }, 3000);
  restoreSupplierSession();
})();
