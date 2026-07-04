import { ChevronDown } from "lucide-react";

interface ImmersiveHeaderProps {
  current: {
    cover?: string;
    title?: string;
    artist?: string;
  } | null;
  onClose: () => void;
}

export function ImmersiveHeader({ current, onClose }: ImmersiveHeaderProps) {
  return (
    <>
      {/* 顶部拖拽区域（Tauri 窗口拖拽） */}
      <div className="absolute top-0 left-0 right-0 h-10 flex">
        {/* 左侧红绿灯让位 */}
        <div className="w-[80px]" />
        {/* 可拖动区域 */}
        <div
          data-tauri-drag-region
          className="flex-1"
        />
        {/* 关闭按钮 */}
        <button
          type="button"
          onClick={onClose}
          className="flex items-center justify-center w-12 h-full cursor-pointer text-white/60 transition-colors hover:text-white pr-2"
          aria-label="关闭沉浸式视图"
        >
          <ChevronDown className="h-7 w-7" />
        </button>
      </div>

      {/* 歌曲信息 */}
      {current && (
        <div className="absolute top-10 left-6 flex items-center gap-3 pointer-events-auto z-10 select-none">
          {current.cover && (
            <img
              src={current.cover}
              alt={current.title || ""}
              className="w-10 h-10 rounded-lg object-cover"
            />
          )}
          <div>
            <h2 className="text-white text-sm font-medium">{current.title}</h2>
            <p className="text-white/60 text-xs">{current.artist}</p>
          </div>
        </div>
      )}
    </>
  );
}
