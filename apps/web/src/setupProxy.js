const { createProxyMiddleware } = require("http-proxy-middleware");
require("dotenv").config({ path: require("path").resolve(__dirname, "../../../.env") }); // the single .env at the repo root

module.exports = function (app) {
  app.use(
    // pathFilter keeps the full /api/... path (mounting with app.use("/api", ...) would strip it)
    createProxyMiddleware({
      pathFilter: "/api",
      target: `http://localhost:${process.env.VITE_BACKEND_PORT || 7202}`,
      changeOrigin: true,
      logger: console,
    })
  );
};
