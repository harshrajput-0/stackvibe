/** @type {import('next').NextConfig} */
const nextConfig = {
  // Don't tell everyone we use Next.js
  poweredByHeader: false,

  images: {
    // Smaller modern formats, cached for a year
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 31536000,
  },

  // Basic safe headers (these help the Lighthouse "Best practices" score)
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
