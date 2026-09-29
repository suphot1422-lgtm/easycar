import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    root: path.resolve(__dirname),
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000",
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
      { source: "/inventory/icm110c", destination: "/inventory/icm110", permanent: false },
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

