// Tauri 命令统一封装。所有调用 Rust 后端（invoke）的入口都集中在这里，
// 用具名函数 + 类型签名包住裸字符串命令名，避免命令名散落各处、参数类型不一致。
// 对应 Rust 端 src-tauri/src/lib.rs 里的 #[tauri::command]。
import { invoke } from "@tauri-apps/api/core";

/** 对应 Rust 的 greet 命令 */
export function greet(name: string): Promise<string> {
  return invoke<string>("greet", { name });
}
