"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GlassPill } from "./LiquidGlass";
import { LiquidGlass } from "./LiquidGlass";

/**
 * 玻璃风格下拉菜单：触发器为 GlassPill 胶囊，下拉面板为 LiquidGlass 浮层。
 * 下拉内容通过 portal 渲染到 document.body（fixed 定位），避免被父级 overflow: hidden 裁剪。
 * 点击触发器切换开合，点击外部自动关闭。
 */
export function GlassDropdown({
  trigger,
  children,
  align = "left",
  className = "",
  contentClassName = "",
}: {
  /** 触发器内容（传入 GlassPill 内） */
  trigger: React.ReactNode;
  /** 下拉面板内容 */
  children: React.ReactNode;
  /** 面板对齐方式：left / right */
  align?: "left" | "right";
  /** GlassPill 外层 className */
  className?: string;
  /** 下拉面板 LiquidGlass 外层 className */
  contentClassName?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // 打开时定位面板
  useEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const offset = 4; // 触发器与面板间距
    setPos({
      top: rect.bottom + offset,
      left:
        align === "right"
          ? rect.right // 后续在渲染时再减去面板宽度
          : rect.left,
    });
  }, [isOpen, align]);

  // 点击外部关闭
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (
        triggerRef.current?.contains(t) ||
        contentRef.current?.contains(t)
      ) {
        return;
      }
      setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  // 面板内容（portal 到 body）
  const panel =
    isOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={contentRef}
            className={`glass-dropdown-content ${contentClassName}`}
            style={{
              position: "fixed",
              top: pos.top,
              ...(align === "right"
                ? { right: window.innerWidth - pos.left }
                : { left: pos.left }),
              zIndex: 50,
            }}
          >
            <LiquidGlass borderRadius={16}>
              <div className="p-1">{children}</div>
            </LiquidGlass>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div
        ref={triggerRef}
        onClick={() => setIsOpen((v) => !v)}
        className="cursor-pointer"
      >
        <GlassPill
          active={isOpen}
          contentClassName="gap-1 py-1 pl-1 pr-1.5"
          className={className}
        >
          {trigger}
        </GlassPill>
      </div>
      {panel}
    </>
  );
}
