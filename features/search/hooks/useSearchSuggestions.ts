"use client";

import { useEffect } from "react";
import {
  searchSuggestions,
  type MusicProvider,
} from "@/lib/tauri/commands";
import { useProviderStore } from "@/stores/provider";
import { useSearchStore } from "../store";
import { useDebouncedValue } from "./useDebouncedValue";

const SUGGESTION_MIN_LENGTH = 1;

/**
 * 联想（搜索建议）编排 hook。
 * 监听 store.keyword（防抖）与当前 provider，自动拉取联想词写入 store.suggestions。
 * 在任意位置（NavBar、/search、/home）调用一次即可共享联想状态。
 *
 * 注意：store 是全局的，所以多个组件同时使用本 hook 时联想请求会重复，但写入的是同一份 store。
 * 实际使用中同一时刻通常只有一个挂载点（要么 NavBar 展开，要么页面里），不会有严重浪费。
 */
export function useSearchSuggestions() {
  const keyword = useSearchStore((s) => s.keyword);
  const provider = useProviderStore((s) => s.provider);
  const setSuggestions = useSearchStore((s) => s.setSuggestions);
  const setIsLoadingSuggestions = useSearchStore(
    (s) => s.setIsLoadingSuggestions,
  );

  const debouncedKeyword = useDebouncedValue(keyword, 250);

  useEffect(() => {
    const kw = debouncedKeyword.trim();
    if (kw.length < SUGGESTION_MIN_LENGTH) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    setIsLoadingSuggestions(true);
    searchSuggestions(kw, provider as MusicProvider)
      .then((list) => {
        if (!cancelled) setSuggestions(list);
      })
      .catch(() => {
        if (!cancelled) setSuggestions([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSuggestions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedKeyword, provider, setSuggestions, setIsLoadingSuggestions]);
}