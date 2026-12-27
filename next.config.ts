import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // หน้าในแอปเป็นโครงเปล่า ข้อมูลมาจาก API ที่ตรวจสิทธิ์ทุกครั้ง จึงจำโครงไว้ได้ กลับมาหน้าเดิมไม่ต้องรอ server
    staleTimes: { dynamic: 300 },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

export default nextConfig;
