import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    root: path.resolve(__dirname),
  },
  typescript: {
    // Local `npx tsc --noEmit` is mandatory before every push; skip redundant 3+ min check on 4-vCPU VPS
    ignoreBuildErrors: true,
  },
  experimental: {
    turbopackFileSystemCacheForBuild: true,
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "https://opensoft.aimar.cloud",
  },
  async redirects() {
    return [
      { source: "/setup1/ssm110c", destination: "/setup1/ssm110", permanent: false },
      { source: "/setup1/ssm111c", destination: "/setup1/ssm111", permanent: false },
      { source: "/setup1/ssm120c", destination: "/setup1/ssm120", permanent: false },
      { source: "/setup1/ssm130c", destination: "/setup1/ssm130", permanent: false },
      { source: "/setup1/ssm160c", destination: "/setup1/ssm160", permanent: false },
      { source: "/setup1/ssm170c", destination: "/setup1/ssm170", permanent: false },
      { source: "/setup1/ssm180c", destination: "/setup1/ssm180", permanent: false },
      { source: "/setup1/ssr110c", destination: "/setup1/reports?r=ssr110", permanent: false },
      { source: "/setup1/ssr120", destination: "/setup1/reports?r=ssr120", permanent: false },
      { source: "/setup1/ssr140", destination: "/setup1/reports?r=ssr140", permanent: false },
      { source: "/setup1/ssr130", destination: "/setup1/reports?r=ssr130", permanent: false },
      { source: "/setup1/ssr160", destination: "/setup1/reports?r=ssr160", permanent: false },
      { source: "/setup1/icr310c", destination: "/setup1/reports?r=ir310", permanent: false },
      { source: "/setup1/icr210c", destination: "/setup1/reports?r=ir210", permanent: false },
      { source: "/setup1/ssr180", destination: "/setup1/reports?r=ssr180", permanent: false },
      { source: "/setup1/ssr210", destination: "/setup1/reports?r=ssr210", permanent: false },
      { source: "/setup1/ssr230", destination: "/setup1/reports?r=ssr230", permanent: false },
      { source: "/gl/glm110c", destination: "/gl/glm110", permanent: false },
      { source: "/gl/glm120c", destination: "/gl/glm120", permanent: false },
      { source: "/gl/glm130c", destination: "/gl/glm130", permanent: false },
      { source: "/gl/glm140c", destination: "/gl/glm140", permanent: false },
      { source: "/gl/glm150c", destination: "/gl/glm150", permanent: false },
      { source: "/gl/glm210c", destination: "/gl/glm210", permanent: false },
      { source: "/gl/glq110c", destination: "/gl/glq110", permanent: false },
      { source: "/gl/glr110c", destination: "/gl/glr110", permanent: false },
      { source: "/gl/glr120c", destination: "/gl/glr120", permanent: false },
      { source: "/gl/glr130c", destination: "/gl/glr130", permanent: false },
      { source: "/gl/glr140c", destination: "/gl/glr140", permanent: false },
      { source: "/gl/glr150c", destination: "/gl/glr150", permanent: false },
      { source: "/gl/glr210c", destination: "/gl/glr210", permanent: false },
      { source: "/gl/glr220c", destination: "/gl/glr220", permanent: false },
      { source: "/gl/glr310c", destination: "/gl/glr310", permanent: false },
      { source: "/gl/glr320c", destination: "/gl/glr320", permanent: false },
      { source: "/gl/glr330c", destination: "/gl/glr330", permanent: false },
      { source: "/gl/glr340c", destination: "/gl/glr340", permanent: false },
      { source: "/gl/glr350c", destination: "/gl/glr350", permanent: false },
      { source: "/gl/glr410c", destination: "/gl/glr410", permanent: false },
      { source: "/gl/glp310c", destination: "/gl/glp310", permanent: false },
    ];
  },
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
    return [
      {
        source: "/api/:path*",
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;

