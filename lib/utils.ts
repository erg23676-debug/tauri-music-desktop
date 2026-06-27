// 通用纯工具函数（无业务语义、无副作用），按需补充。

/** 把秒数格式化为 mm:ss，用于播放进度/时长展示 */
export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
