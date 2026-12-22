const fs = require("node:fs");
const path = require("node:path");

const apiUrl = process.env.API_BASE_URL || process.env.VITE_API_URL || "";
const config = `window.HOTELPOS_SUPPLIER_CONFIG = ${JSON.stringify({ apiUrl })};\n`;
fs.writeFileSync(path.join(__dirname, "..", "config.js"), config, "utf8");
console.log(apiUrl ? "Supplier API URL configured for build." : "No build API URL set; localhost is available only in local development.");
