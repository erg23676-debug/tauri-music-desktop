"use client";

interface LiquidGlassProps {
  children: React.ReactNode;
  className?: string;
  borderRadius?: number;
}

export function LiquidGlass({
  children,
  className = "",
  borderRadius = 16,
}: LiquidGlassProps) {
  const r = `${borderRadius}px`;

  return (
    <div className={`liquid-glass ${className}`} style={{ borderRadius: r }}>
      <div className="liquid-glass-inner" style={{ borderRadius: r }}>
        <div className="liquid-glass-sheen" style={{ borderRadius: `${r} ${r} 0 0` }} />
        {children}
      </div>
    </div>
  );
}
