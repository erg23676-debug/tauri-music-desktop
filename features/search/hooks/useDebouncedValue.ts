"use client";

import { useEffect, useState } from "react";

/**
 * 通用防抖 hook：返回一个经过防抖处理的值。
 * 适合用于搜索输入框的关键词、过滤条件等。
 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}