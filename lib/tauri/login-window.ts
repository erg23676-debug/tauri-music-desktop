import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type MusicProvider = "netease" | "qq";

/**
 * 打开登录窗口
 *
 * 流程：
 * 1. 调用 Rust 命令 open_login，创建新窗口加载第三方登录页面
 * 2. Rust 端定期通过 eval() 检测 document.cookie
 * 3. 检测到登录 Cookie 后，JS 通过 IPC 调用 login_cookie_detected
 * 4. Rust 保存 Cookie 并发送 login:completed 事件
 * 5. 前端收到事件后 resolve
 *
 * 用户手动关闭窗口未登录时，Rust 端发送 login:closed 事件，前端 reject 取消登录。
 *
 * @param provider - 音源类型
 * @returns Promise<void>
 */
export function openLoginWindow(provider: MusicProvider): Promise<void> {
  return new Promise(async (resolve, reject) => {
    let settled = false;

    // 监听登录完成事件
    const unlistenComplete = await listen<string>("login:completed", (event) => {
      if (event.payload === provider && !settled) {
        settled = true;
        unlistenComplete();
        unlistenClosed();
        resolve();
      }
    });

    // 监听窗口关闭事件（用户未登录手动关闭）
    const unlistenClosed = await listen<string>("login:closed", (event) => {
      if (event.payload === provider && !settled) {
        settled = true;
        unlistenComplete();
        unlistenClosed();
        reject(new Error("登录已取消"));
      }
    });

    // 打开登录窗口
    try {
      await invoke("open_login", { provider });
    } catch (err) {
      if (!settled) {
        settled = true;
        unlistenComplete();
        unlistenClosed();
        reject(err);
      }
      return;
    }

    // 超时处理（5 分钟）
    setTimeout(() => {
      if (!settled) {
        settled = true;
        unlistenComplete();
        unlistenClosed();
        // 关闭登录窗口
        invoke("close_login_window", { provider }).catch(() => {});
        reject(new Error("登录超时"));
      }
    }, 5 * 60 * 1000);
  });
}
