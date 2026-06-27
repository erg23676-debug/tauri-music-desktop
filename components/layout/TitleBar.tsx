import { TITLEBAR_HEIGHT, TRAFFIC_LIGHT_INSET } from "@/config/layout";

/**
 * 全局顶栏（macOS Overlay 模式）。
 * 整条作为窗口拖动区（data-tauri-drag-region）；放交互按钮时，按钮所在元素不要带该属性，
 * 否则点击会被当成拖动窗口。左区预留 padding 给 macOS 红绿灯让位。
 * 三区插槽（左/中/右）目前为空，后续往对应位置加导航/搜索/按钮即可。
 */
export function TitleBar() {
  return (
    <header
      data-tauri-drag-region
      className="flex flex-none select-none items-center"
      style={{ height: TITLEBAR_HEIGHT }}
    >
      {/* 左区：给红绿灯让位；未来放标题/导航（加按钮时该子元素不要带 drag 属性） */}
      <div
        className="flex items-center gap-2"
        style={{ paddingLeft: TRAFFIC_LIGHT_INSET }}
      >
        {/* TODO: 左侧内容 */}
      </div>

      {/* 中区：弹性占位 + 拖动区；未来放全局搜索框 */}
      <div data-tauri-drag-region className="flex-1 self-stretch" />

      {/* 右区：未来放操作按钮（设置/账号/更多） */}
      <div className="flex items-center gap-2 pr-3">
        {/* TODO: 右侧操作按钮 */}
      </div>
    </header>
  );
}
