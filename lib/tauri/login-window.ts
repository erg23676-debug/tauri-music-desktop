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
 * @param provider - 音源类型
 * @returns Promise<void>
 */
export function openLoginWindow(provider: MusicProvider): Promise<void> {
  return new Promise(async (resolve, reject) => {
    let settled = false;

    // 监听登录完成事件
    const unlisten = await listen<string>("login:completed", (event) => {
      if (event.payload === provider && !settled) {
        settled = true;
        unlisten();
        resolve();
      }
    });

    // 打开登录窗口
    try {
      await invoke("open_login", { provider });
    } catch (err) {
      if (!settled) {
        settled = true;
        unlisten();
        reject(err);
      }
      return;
    }

    // 超时处理（5 分钟）
    setTimeout(() => {
      if (!settled) {
        settled = true;
        unlisten();
        // 关闭登录窗口
        invoke("close_login_window", { provider }).catch(() => {});
        reject(new Error("登录超时"));
      }
    }, 5 * 60 * 1000);
  });
}
