/** @type {import('next').NextConfig} */
// The site is exported as static files, served by GitHub Pages or Cloudflare (see hosting/README.md).
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
