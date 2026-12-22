const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const vm = require("node:vm");

test("supplier app required files exist", () => {
  for (const file of ["index.html", "app.js", "config.js", "styles.css"]) {
    assert.ok(fs.existsSync(file), `${file} should exist`);
  }
  assert.ok(fs.existsSync("../kitchen-monitor/index.html"), "Kitchen monitor should be in its own app folder");
});

test("supplier app contains order workflow", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const js = fs.readFileSync("app.js", "utf8");
  assert.match(html, /Customer Name/);
  assert.match(html, /Mobile Number/);
  assert.match(js, /\/api\/v1\/supplier\/orders/);
  assert.match(js, /Cannot reach the HotelPOS API/);
  assert.match(js, /request_id:\s*pendingRequestId/);
  assert.match(fs.readFileSync("index.html", "utf8"), /<script src="config\.js\?v=1"><\/script>\s*<script src="app\.js\?v=11"/);
});

test("new orders select items before customer details and submission", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const js = fs.readFileSync("app.js", "utf8");
  assert.match(html, /id="itemsStep"/);
  assert.match(html, /id="nextToDetails"/);
  assert.match(html, /id="detailsStep"/);
  assert.match(html, /id="backToItems"/);
  assert.match(html, /id="submitSupplierOrder"/);
  assert.match(js, /Select at least one menu item before continuing/);
  assert.match(js, /showOrderStep\("details"\)/);
});

test("supplier dine-in flow selects a table and renders available item images", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const js = fs.readFileSync("app.js", "utf8");
  const api = fs.readFileSync("../local-api/run_local_api.py", "utf8");
  assert.match(html, /<option value="dine_in" selected>Dine-in<\/option>/);
  assert.match(html, /id="tableSelect"/);
  assert.match(js, /\/api\/v1\/supplier\/tables/);
  assert.match(js, /table_id:\s*tableId/);
  assert.match(js, /Table \$\{order\.table_number\}/);
  assert.match(js, /Table not assigned/);
  assert.match(api, /"table_id,table_number,delivery_address,note,status,estimated_total,"/);
  assert.match(js, /image_data_url/);
  assert.match(js, /The selected table is occupied when the order is sent/);
});

test("supplier login uses the new responsive branded layout", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const css = fs.readFileSync("styles.css", "utf8");
  assert.match(html, /class="login-shell"/);
  assert.match(html, /id="supplierLogin"/);
  assert.match(css, /\.login-shell/);
  assert.match(css, /@media \(max-width: 600px\)/);
});

test("My Orders uses responsive cards instead of a clipped mobile table", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const js = fs.readFileSync("app.js", "utf8");
  const css = fs.readFileSync("styles.css", "utf8");
  assert.match(html, /id="supplierOrders" class="orders-grid"/);
  assert.match(js, /class="order-card"/);
  assert.match(css, /\.orders-grid \{ display: grid/);
  assert.match(css, /\.orders-grid \{ grid-template-columns: minmax\(0,1fr\)/);
});

test("supplier order views hide order IDs and customer mobile numbers", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const js = fs.readFileSync("app.js", "utf8");
  const ordersView = js.slice(js.indexOf("async function loadOrders"), js.indexOf('$("supplierOrders").addEventListener'));
  const detailView = js.slice(js.indexOf("modal.innerHTML"), js.indexOf("document.body.appendChild(modal)"));
  const statusView = js.slice(js.indexOf("async function loadStatus"), js.indexOf("function escapeHtml"));
  assert.doesNotMatch(html, /<th>Order<\/th>|<th>Mobile<\/th>/);
  assert.match(ordersView, /data-order-id=/);
  assert.doesNotMatch(ordersView, /order\.order_number|order\.customer_phone/);
  assert.doesNotMatch(detailView, /order\.order_number|order\.customer_phone/);
  assert.doesNotMatch(statusView, /order\.order_number|order\.customer_phone/);
});

test("supplier app restores an authenticated session after refresh", async () => {
  const classes = new Map();
  const elements = new Map();
  const values = new Map([
    ["supplierToken", "saved-token"],
    ["supplierName", "Previous Supplier"]
  ]);
  const element = (id) => {
    if (!elements.has(id)) {
      const state = new Set();
      const classList = {
        add: (name) => state.add(name),
        remove: (name) => state.delete(name),
        contains: (name) => state.has(name),
        toggle: (name, force) => {
          if (force === undefined ? !state.has(name) : force) state.add(name);
          else state.delete(name);
        }
      };
      elements.set(id, {
        classList,
        addEventListener() {},
        parentElement: { classList },
        textContent: "",
        innerHTML: "",
        value: ""
      });
      classes.set(id, state);
    }
    return elements.get(id);
  };
  element("loginView");
  element("appView");
  classes.get("appView").add("hidden");

  const apiCalls = [];
  const apiOrigin = "https://api.example.test";
  vm.runInNewContext(fs.readFileSync("app.js", "utf8"), {
    document: {
      getElementById: element,
      querySelectorAll: () => []
    },
    window: { HOTELPOS_SUPPLIER_CONFIG: { apiUrl: apiOrigin } },
    localStorage: {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key)
    },
    fetch: async (url, options) => {
      apiCalls.push({ url, options });
      let data = {};
      if (url.endsWith("/supplier/auth/session")) data = { user: { name: "Previous Supplier" } };
      if (url.endsWith("/supplier/menu") || url.endsWith("/supplier/orders")) data = [];
      return { ok: true, status: 200, json: async () => data };
    },
    setInterval() {},
    setTimeout() {}
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(values.get("supplierToken"), "saved-token");
  assert.equal(classes.get("loginView").has("hidden"), true);
  assert.equal(classes.get("appView").has("hidden"), false);
  assert.ok(apiCalls.some((call) => call.url.endsWith("/supplier/auth/session")));
  assert.ok(apiCalls.every((call) => call.url.startsWith(apiOrigin)));
  assert.ok(apiCalls.every((call) => call.options.headers.Authorization === "Bearer saved-token"));
});

test("desktop has a separate admin supplier-account module", () => {
  const html = fs.readFileSync("../desktop/src/renderer/suppliers.html", "utf8");
  const common = fs.readFileSync("../desktop/src/renderer/assets/js/common.js", "utf8");
  assert.match(html, /Create App Login/);
  assert.match(html, /Kitchen monitor/);
  assert.match(html, /\/api\/v1\/suppliers/);
  assert.match(common, /Supplier & Kitchen Accounts/);
});
