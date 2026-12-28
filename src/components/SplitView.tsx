/** รายการกับแผงข้าง: จอกว้างพอแผงค้างข้างกัน จอเล็กแผงลงไปต่อท้าย */
export function SplitView({
  children,
  side,
  sideLabel,
  from = "xl",
  width = "md",
  className = "",
}: {
  children: React.ReactNode;
  side: React.ReactNode;
  sideLabel: string;
  from?: "lg" | "xl" | "2xl";
  width?: "sm" | "md" | "lg";
  className?: string;
}) {
  const columns = {
    lg: { sm: "lg:grid-cols-[minmax(0,1fr)_20rem]", md: "lg:grid-cols-[minmax(0,1fr)_22.5rem]", lg: "lg:grid-cols-[minmax(0,1fr)_30rem]" },
    xl: { sm: "xl:grid-cols-[minmax(0,1fr)_20rem]", md: "xl:grid-cols-[minmax(0,1fr)_22.5rem]", lg: "xl:grid-cols-[minmax(0,1fr)_30rem]" },
    "2xl": { sm: "2xl:grid-cols-[minmax(0,1fr)_20rem]", md: "2xl:grid-cols-[minmax(0,1fr)_22.5rem]", lg: "2xl:grid-cols-[minmax(0,1fr)_30rem]" },
  }[from][width];
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:gap-6 ${columns} ${className}`}>
      <div className="min-w-0">{children}</div>
      <aside aria-label={sideLabel} className="min-w-0 space-y-4 lg:space-y-6">{side}</aside>
    </div>
  );
}
