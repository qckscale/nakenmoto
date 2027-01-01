const path = require("path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Only the Docker image (test environment) needs a self-contained server. Vercel does not.
  ...(process.env.NEXT_OUTPUT === "standalone" && {
    output: "standalone",
    // The dependencies live in the workspace root, two levels up.
    outputFileTracingRoot: path.join(__dirname, "../../"),
  }),
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn.sanity.io" },
    ],
  },
};

module.exports = nextConfig;
