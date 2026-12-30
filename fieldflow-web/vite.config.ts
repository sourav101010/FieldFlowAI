import react from "@vitejs/plugin-react";
import { defineConfig, type ProxyOptions } from "vite";

// The website asks its own address (/api) and Vite passes it on to the backend. The browser then needs no extra
// permission request (CORS) for each call. 127.0.0.1 and not "localhost": on Windows "localhost" is tried as IPv6 first,
// where the backend doesn't listen, and that costs up to two seconds per connection.
const api: ProxyOptions = {
  target: "http://127.0.0.1:8000",
  rewrite: (path) => path.replace(/^\/api/, ""),
  configure: (proxy) => {
    // Tells the website that the backend is not running.
    proxy.on("error", (_error, _request, response) => {
      if ("writeHead" in response && !response.headersSent) response.writeHead(502).end();
    });
  },
};

// "host" lets a phone on the same Wi-Fi open the link that a technician gets by email.
// Google sign-in is registered for port 5173, so fail loudly instead of moving to another port.
export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173, strictPort: true, proxy: { "/api": api }, warmup: { clientFiles: ["./src/main.tsx", "./src/pages/*.tsx"] } },
  preview: { host: true, port: 5173, strictPort: true, proxy: { "/api": api } },
});
