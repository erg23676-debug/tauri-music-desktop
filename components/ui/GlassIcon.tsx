"use client";

import { type LucideIcon } from "lucide-react";

interface GlassIconProps {
  /** 图标组件 */
  icon: LucideIcon;
  /** 图标大小 */
  size?: "sm" | "md" | "lg";
  /** 激活状态 */
  active?: boolean;
  /** 自定义类名 */
  className?: string;
  /** 点击事件 */
  onClick?: () => void;
  /** 标题 */
  title?: string;
  /** 是否禁用 */
  disabled?: boolean;
}

/**
 * 液态玻璃图标组件
 * 自动根据主题（明/暗）切换图标颜色
 * 适用于所有需要图标的场景
 */
export function GlassIcon({
  icon: Icon,
  size = "md",
  active = false,
  className = "",
  onClick,
  title,
  disabled = false,
}: GlassIconProps) {
  // 尺寸映射
  const sizeClasses = {
    sm: "h-3 w-3",
    md: "h-4 w-4",
    lg: "h-5 w-5",
  };

  // 按钮尺寸映射
  const buttonSizeClasses = {
    sm: "p-1",
    md: "p-1.5",
    lg: "p-2",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`
        glass-icon-button ${buttonSizeClasses[size]}
        ${active ? "glass-icon-active" : "glass-icon-default"}
        ${disabled ? "opacity-50 cursor-not-allowed" : ""}
        ${className}
      `}
      title={title}
    >
      <Icon className={sizeClasses[size]} />
    </button>
  );
}

/**
 * 图标按钮容器组件
 * 用于包裹多个图标按钮
 */
export function GlassIconGroup({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      {children}
    </div>
  );
}

/**
 * 纯图标组件（无按钮包装）
 * 用于不需要点击事件的场景
 */
export function GlassIconOnly({
  icon: Icon,
  size = "md",
  className = "",
}: {
  icon: LucideIcon;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClasses = {
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-6 w-6",
  };

  return (
    <Icon
      className={`${sizeClasses[size]} glass-text-primary ${className}`}
    />
  );
}
