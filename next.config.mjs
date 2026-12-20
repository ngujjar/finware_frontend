/** @type {import('next').NextConfig} */
const nextConfig = {
  agentRules: false,
  output: "standalone",
  images: {
    unoptimized: true,
  },
}

export default nextConfig
