# 液态玻璃风格播放器组件

这是一个采用液态玻璃设计风格的音乐播放器组件，为 Tauri 音乐桌面应用提供优雅的视觉体验。

## 特性

- 🎨 **液态玻璃效果** - 中度磨砂的毛玻璃效果，支持明暗主题
- 💊 **胶囊形状设计** - 播放器采用胶囊形状，视觉更加简洁优雅
- 🎵 **三栏布局** - 参考 Mineradio 设计，左侧封面+信息、中间播放控制、右侧功能按钮
- 🎛️ **完整播放控制** - 播放/暂停、上下首、随机播放、单曲循环
- 📊 **进度条** - 顶部进度条，悬浮显示时间，纯色进度条，清晰可见
- 🔊 **音量控制** - 音量滑块、静音切换，带进度颜色显示
- 🎯 **统一图标** - 使用 GlassIcon 组件，自动根据主题切换颜色
- 🚫 **禁止选中** - 整个播放器禁止文本选中
- 📱 **响应式设计** - 适配不同屏幕尺寸
- ✨ **流畅动画** - 平滑的状态过渡和交互反馈

## 组件结构

```
features/player/
├── components/
│   ├── PlayerContainer.tsx      # 播放器主容器
│   ├── CoverArt.tsx            # 封面图片组件
│   ├── TrackInfo.tsx           # 歌曲信息组件
│   ├── PlaybackControls.tsx    # 播放控制组件
│   ├── ProgressBar.tsx         # 进度条组件
│   ├── VolumeControl.tsx       # 音量控制组件
│   ├── PlayQueue.tsx           # 播放队列组件
│   ├── LyricsDisplay.tsx       # 歌词显示组件
│   └── index.ts                # 组件导出
├── hooks/
│   ├── usePlayer.ts            # 播放器逻辑 hook
│   ├── useAudio.ts             # 音频控制 hook
│   ├── useLyrics.ts            # 歌词同步 hook
│   └── index.ts                # hooks 导出
├── styles/
│   └── glass.css               # 液态玻璃样式
├── types.ts                    # 类型定义
├── index.ts                    # 模块导出
└── README.md                   # 说明文档

components/ui/
├── GlassIcon.tsx               # 通用图标组件（自动主题切换）
└── index.ts                    # 组件导出
```

## 使用方法

### 1. 导入组件

```tsx
import { PlayerContainer } from "@/features/player/components";
```

### 2. 在页面中使用

```tsx
export default function MyPage() {
  return (
    <div>
      {/* 页面内容 */}
      <PlayerContainer />
    </div>
  );
}
```

### 3. 使用播放器 hook

```tsx
import { usePlayer } from "@/features/player/hooks";

function MyComponent() {
  const {
    current,
    isPlaying,
    playTrack,
    playNext,
    playPrevious,
    toggle,
  } = usePlayer();

  return (
    <div>
      <p>当前播放: {current?.title}</p>
      <button onClick={toggle}>
        {isPlaying ? "暂停" : "播放"}
      </button>
    </div>
  );
}
```

### 4. 状态管理

播放器状态由 Zustand store 管理，可以在任何组件中访问：

```tsx
import { usePlayerStore } from "@/stores/player";

function MyComponent() {
  const { current, isPlaying, queue } = usePlayerStore();

  return (
    <div>
      <p>队列中有 {queue.length} 首歌曲</p>
    </div>
  );
}
```

### 5. 使用图标组件

全局公共图标组件，自动根据主题切换颜色：

```tsx
import { GlassIcon, GlassIconGroup, GlassIconOnly } from "@/components/ui";
import { Heart, Plus, Music } from "lucide-react";

// 单个图标按钮
<GlassIcon icon={Heart} size="sm" title="红心" />

// 图标组
<GlassIconGroup>
  <GlassIcon icon={Heart} size="sm" />
  <GlassIcon icon={Plus} size="sm" />
</GlassIconGroup>

// 纯图标（无按钮）
<GlassIconOnly icon={Music} size="md" />
```

## 样式定制

### 液态玻璃效果

样式定义在 `styles/glass.css` 中，主要 CSS 类：

- `.glass` - 基础毛玻璃效果
- `.glass-shine` - 顶部光泽效果
- `.glass-button` - 按钮样式
- `.glass-progress` - 进度条样式
- `.glass-slider` - 滑块样式
- `.glass-list-item` - 列表项样式

### 自定义主题

组件支持明暗主题自动适配，使用 CSS 变量：

```css
:root {
  --background: #f6f6f6;
  --foreground: #0f0f0f;
  --primary: #6d4df2;
}

.dark {
  --background: #1c1c1e;
  --foreground: #f6f6f6;
}
```

## 演示页面

访问 `/player` 页面查看播放器组件的完整演示。

## 依赖

- React 19
- Next.js 15
- Tailwind CSS 4
- Zustand 5
- Lucide React (图标库)

## 注意事项

1. 音频播放需要实际的音频文件，演示中使用模拟数据
2. 歌词数据需要从 API 获取，演示中使用模拟数据
3. 封面图片需要实际的图片文件，演示中使用占位图
4. 建议在 Tauri 环境中运行以获得最佳体验

## 开发

```bash
# 安装依赖
pnpm install

# 启动开发服务器
pnpm dev

# 构建项目
pnpm build
```

## 许可证

MIT