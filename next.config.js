/** @type {import('next').NextConfig} */
// The site is exported as static files and hosted on GitHub Pages.
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
