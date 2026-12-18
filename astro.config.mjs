import { defineConfig } from "astro/config";

export default defineConfig({
  srcDir: "./site/src",
  publicDir: "./site/public",
  outDir: "./dist",
  output: "static",
  trailingSlash: "always",
  vite: { define: { "import.meta.env.TTSMINT_SELF_HOSTED": true } },
});
