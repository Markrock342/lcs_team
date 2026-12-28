import Image from "next/image";

const SIZES = {
  xs: 32,
  sm: 40,
  md: 56,
  lg: 100,
  xl: 140,
} as const;

export function Logo({
  size = "md",
  className = "",
}: {
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const px = SIZES[size];

  return (
    <Image
      src="/logo.png"
      alt="Limit Code Studio"
      width={px}
      height={px}
      unoptimized
      // ไฟล์โลโก้เป็นวงกลมบนพื้นทึบ ตัดขอบตามวงแล้วไม่เห็นเป็นกล่อง
      className={`rounded-full object-cover [clip-path:circle(47%)] ${className}`}
      priority={size === "lg" || size === "xl"}
    />
  );
}
