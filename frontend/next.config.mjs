/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: ["images.unsplash.com", "avatars.githubusercontent.com"],
  },
  async rewrites() {
    if (process.env.NEXT_PUBLIC_API_URL === "/api") {
      const target = process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:7860";
      return [
        {
          source: "/api/v1/:path*",
          destination: `${target}/api/v1/:path*`,
        },
      ];
    }
    return [];
  },
};

export default nextConfig;
