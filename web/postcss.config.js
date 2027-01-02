const path = require("node:path");

// Turbopack and webpack resolve a relative plugin path from different folders.
const scalableText = path.join(process.cwd(), "postcss", "scalable-text.cjs");

module.exports = {
  plugins: {
    tailwindcss: {},
    [scalableText]: {},
    autoprefixer: {},
  },
};
