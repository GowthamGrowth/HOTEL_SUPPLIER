const fs = require("node:fs");

for (const file of ["index.html", "app.js", "config.js", "styles.css"]) {
  if (!fs.existsSync(file)) {
    console.error(`Missing required file: ${file}`);
    process.exit(1);
  }
}
console.log("Supplier web build validation passed");
