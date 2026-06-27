# 主题系统开发规范

本项目的主题系统基于 **Tailwind v4 CSS 变量 token + 自建 Zustand store**，支持明/暗模式与多套配色，
可跟随系统也可手动切换，选择持久化。后续所有 UI 开发请遵循本文档。

## 设计模型：两个正交维度

| 维度 | 取值 | 作用于 `<html>` |
|---|---|---|
| **mode 明暗** | `light` / `dark` / `system` | `system` 解析后 toggle `.dark` 类 |
| **accent 配色** | `violet` / `blue` / `green` / `orange` / `rose` | 写入 `data-accent` 属性 |

最终形态示例：`<html class="dark" data-accent="violet">`。
两者独立组合：明暗决定底色/前景，配色决定 `primary` 系列（按钮、强调、ring）。

相关文件：
- 常量与类型：`config/theme.ts`
- 状态与持久化：`stores/theme.ts`（`useThemeStore`）
- 应用到 DOM：`components/theme/ThemeProvider.tsx`
- 防闪脚本：`components/theme/ThemeScript.tsx`
- 切换 UI：`components/theme/ThemeSwitcher.tsx`
- token 定义：`app/globals.css`

## 语义 token 清单

颜色全部走语义 token（定义在 `app/globals.css`，经 `@theme inline` 暴露为工具类）：

| token | 工具类 | 用途 |
|---|---|---|
| `--background` / `--foreground` | `bg-background` / `text-foreground` | 页面底色 / 主文字 |
| `--card` / `--card-foreground` | `bg-card` / `text-card-foreground` | 卡片/面板底色与文字 |
| `--muted` / `--muted-foreground` | `bg-muted` / `text-muted-foreground` | 次要背景 / 次要文字 |
| `--border` | `border-border` | 边框/分割线 |
| `--ring` | `ring-ring` | focus/选中描边 |
| `--destructive` / `--destructive-foreground` | `bg-destructive` / `text-destructive-foreground` | 危险/删除（红） |
| `--primary` / `--primary-foreground` | `bg-primary` / `text-primary-foreground` | 主题色（随 accent 变） |

**命名规范**：token 用**语义命名**（表达「用途」），不用具体色名。
例：用 `--primary` 不用 `--violet`；用 `--muted-foreground` 不用 `--gray-500`。

## 使用约定（硬规则）

1. **只用语义工具类着色，禁止写死颜色。**
   - ✅ `className="bg-card text-foreground border border-border"`
   - ❌ `className="bg-white text-[#0f0f0f] border-zinc-200"`
   - ❌ `style={{ color: "#0f0f0f" }}`（色块/swatch 等"数据驱动的颜色"除外，如 ThemeSwitcher 的色点）
2. **暗色用 `dark:` 变体**，不要再写 `@media (prefers-color-scheme)`。
   - 多数情况下你**不需要**写 `dark:`——因为 token 本身已随 `.dark` 切换，`bg-background` 自动变暗。
     只有当某处明暗需要**额外差异**时才用 `dark:`。
3. **新组件默认消费 token**，让换肤/换配色零成本。

## 组件着色速查（cookbook）

写新组件时按「我要做什么 → 用这些类」对照即可。**绝大多数情况不用写 `dark:`**——token 已随明暗自动切换。

| 我要做的 | 用这些类 |
|---|---|
| 页面/容器底色 + 正文 | `bg-background text-foreground` |
| 卡片 / 面板 | `bg-card text-card-foreground border border-border rounded-lg` |
| 下拉/菜单浮层 | `bg-card border border-border shadow-lg`（暂复用 card；需要时再加 popover token） |
| 主按钮（CTA） | `bg-primary text-primary-foreground hover:opacity-90` |
| 次要/幽灵按钮 | `text-foreground hover:bg-muted` |
| 危险/删除按钮 | `bg-destructive text-destructive-foreground hover:opacity-90` |
| 次要文字 / 说明 | `text-muted-foreground` |
| 输入框 | `bg-card text-foreground border border-border focus:outline-none focus:ring-2 focus:ring-ring` |
| 列表项 / 可点行（hover 高亮） | `hover:bg-muted rounded-md` |
| 选中态（如当前播放/选中项） | `bg-primary text-primary-foreground`（强）或 `bg-muted text-foreground`（弱） |
| 分割线 | `border-border`（如 `border-t border-border`） |
| 图标默认色 / 弱化色 | `text-muted-foreground`，hover 时 `hover:text-foreground` |
| 强调文字（链接/激活） | `text-primary` |

### 完整示例

**卡片 + 标题 + 说明**
```tsx
<div className="rounded-lg border border-border bg-card p-4 text-card-foreground">
  <h3 className="font-medium">歌单标题</h3>
  <p className="mt-1 text-sm text-muted-foreground">共 24 首 · 1 小时 32 分</p>
</div>
```

**三种按钮**
```tsx
<button className="rounded-md bg-primary px-3 py-1.5 text-primary-foreground hover:opacity-90">播放</button>
<button className="rounded-md px-3 py-1.5 text-foreground hover:bg-muted">收藏</button>
<button className="rounded-md bg-destructive px-3 py-1.5 text-destructive-foreground hover:opacity-90">删除</button>
```

**可点列表项（含选中态）**
```tsx
<button
  className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left ${
    active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
  }`}
>
  <span className="truncate">{track.title}</span>
  <span className={active ? "" : "text-muted-foreground"}>{track.artist}</span>
</button>
```

> 找不到合适 token 时（例如需要一个区别于 muted 的 hover 色、或浮层专用底色），
> **不要临时写死颜色**——按下面「新增一个语义 token」补一个，全局可复用且自动支持明暗/配色。

## 如何扩展

### 新增一个配色 accent
1. `config/theme.ts`：`ThemeAccent` 加联合类型值；`ACCENTS` 加一项（key/label/swatch）。
2. `app/globals.css`：加两段——
   ```css
   [data-accent="<key>"]      { --primary: <明色>; --primary-foreground: #fff; }
   .dark[data-accent="<key>"] { --primary: <暗色>; }
   ```
   完成，ThemeSwitcher 会自动多出一个色块。

### 新增一个语义 token
1. `app/globals.css`：在 `:root` 定义明色，在 `.dark` 定义暗色覆盖。
2. 同文件 `@theme inline` 里加映射：`--color-<name>: var(--<name>);`
3. 之后即可用 `bg-<name>` / `text-<name>` 等工具类。

## 切换与持久化机制

- **store**：`useThemeStore` 用 `zustand/middleware` 的 `persist`，把 `{ mode, accent }` 存到
  `localStorage["tauri-music-theme"]`（结构 `{ state: { mode, accent }, version }`）。
- **应用**：`ThemeProvider`（'use client'）订阅 store，解析 mode → toggle `.dark`、设 `data-accent`；
  `mode==='system'` 时监听 `matchMedia('(prefers-color-scheme: dark)')` 自动跟随系统。
- **防闪烁**：`ThemeScript` 是一段内联同步脚本，放在 `app/layout.tsx` 的 `<body>` 首位，
  在 React 渲染前就读 localStorage 把 `.dark`/`data-accent` 设好，避免刷新时颜色闪一下。
  > 它读取的是 persist 的 `{state:{...}}` 结构，存储 key 与 store 一致，改 key 时两处都要改。
- root `<html>` 加了 `suppressHydrationWarning`，因为脚本会在 hydration 前改其属性。

## 排查

- **切换无效**：确认组件用的是语义工具类而非写死颜色；确认 `@theme inline` 里有该 token 映射。
- **刷新闪一下**：确认 `ThemeScript` 在 `<body>` 首位、且存储 key 与 store 一致。
- **system 不跟随**：确认 mode 为 `system`；Tauri 窗口跟随 macOS「外观」设置。
