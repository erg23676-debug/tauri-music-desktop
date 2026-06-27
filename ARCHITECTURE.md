# 目录结构规范

本项目是 **Tauri 2 + Next.js 15（App Router）+ TypeScript** 的桌面音乐应用。
前端采用 **混合组织方式**：全局通用代码按类型分层（`components/`、`lib/`、`hooks/`），
业务功能按模块自含（`features/`）。全局状态用 **Zustand**。

> 关键约束：Tauri 把前端当静态文件打包（`next.config.ts` 里 `output: "export"`），
> 运行时**没有 Node 服务器**。所有页面实际都是客户端代码，用到浏览器 API / 状态 /
> Tauri `invoke` 的组件必须加 `"use client"`。

## 目录总览

```
tauri-music/
├── app/                    # 【路由层】Next.js App Router：只放页面、布局、路由
│   ├── layout.tsx          #   根布局（<html>/<body>、metadata、引入 globals.css）
│   ├── page.tsx            #   首页
│   └── globals.css         #   全局样式 + Tailwind 入口
│
├── components/             # 【全局通用组件】无业务语义、可跨功能复用
│   ├── ui/                 #   基础 UI 原子组件（Button、Slider、Icon...）
│   ├── layout/             #   app 外壳组件（MainLayout、TitleBar）
│   └── theme/              #   主题系统（ThemeProvider/ThemeScript/ThemeSwitcher）→ 见 docs/THEME.md
│
├── features/              # 【业务功能模块】每个功能自含其组件/hooks/类型
│   └── player/             #   播放器功能
│       ├── components/     #     仅本功能用的组件（PlayerBar、ProgressBar...）
│       ├── hooks/          #     仅本功能用的 hooks
│       └── types.ts        #     仅本功能用的类型（Track 等）
│
├── stores/                # 【全局状态】Zustand store，跨页面/跨功能共享的状态
│   └── player.ts           #   播放器状态（当前曲目、队列、播放中）
│
├── lib/                   # 【底层封装】通用、与具体业务无关的能力
│   ├── api/                #   HTTP 请求封装（client.ts，读 config/env）
│   ├── tauri/              #   Tauri invoke 封装（commands.ts，前端调 Rust 的唯一出口）
│   └── utils.ts            #   纯工具函数
│
├── hooks/                 # 【全局通用 hooks】跨功能复用的自定义 hook
├── types/                # 【全局类型】被多个功能共享的类型定义
├── config/               # 【配置】env.ts 统一读取环境变量、常量出口
│
├── docs/                 # 【开发文档】专项规范，如 THEME.md（主题系统）
├── public/               # 静态资源（图标、SVG），按 / 绝对路径引用
└── src-tauri/            # 【Rust 后端】命令、配置、图标（前端迁移不动这里）
    └── src/lib.rs         #   #[tauri::command] 定义处
```

> 主题/换肤相关开发请先读 [docs/THEME.md](./docs/THEME.md)：颜色一律用语义 token 工具类，禁止写死颜色。

## 各目录职责与放置规则

| 目录 | 放什么 | 不放什么 |
|---|---|---|
| `app/` | 路由、页面、布局 | 复杂业务逻辑、可复用组件（抽到 `features/` 或 `components/`） |
| `components/` | 无业务含义、纯展示、可跨功能复用的组件 | 绑定了某功能数据/状态的组件（放该功能的 `features/*/components/`） |
| `features/<功能>/` | 某个业务功能自己的组件、hooks、类型 | 别的功能也要用的东西（提升到全局 `components/`、`hooks/`、`types/`） |
| `stores/` | 跨页面共享的全局状态 | 只在单个组件内的局部状态（用 `useState`） |
| `lib/` | 与业务无关的底层封装（HTTP、invoke、工具） | 业务逻辑 |
| `config/` | 环境变量出口、全局常量 | 逻辑代码 |

## app/ 目录规范（App Router）

`app/` 是 Next.js App Router 的**路由层**，规则由框架强制（文件名约定），
与 `features/`、`lib/` 那种项目自定义约定不同。核心原则：**`app/` 保持薄，
只放路由、页面、布局**；页面内的可复用组件抽到 `features/<功能>/components/`，
逻辑抽到 `lib/`，状态抽到 `stores/`。

### 路由规则

- **文件夹 = 路由段**，目录结构即 URL：`app/library/page.tsx` → `/library`。
- **特殊文件名**才有路由含义；其余文件不会成为路由，可就近 colocate。

| 文件 | 作用 |
|---|---|
| `page.tsx` | 该路由的页面 UI。没有它，该路径不可访问 |
| `layout.tsx` | 共享布局，包裹子路由，导航时**不重新渲染**（适合放播放器底栏、侧边导航） |
| `loading.tsx` | 加载态 UI（Suspense 边界） |
| `error.tsx` | 错误边界 UI（必须是客户端组件） |
| `not-found.tsx` | 404 UI |
| `template.tsx` | 类似 layout，但每次导航**会重新渲染** |
| `route.ts` | API 路由 —— ⚠️ 本项目静态导出下**不可用**（见下） |

- `(分组名)` 圆括号目录 = 路由分组，**不影响 URL**，仅用于组织/共享不同 layout。
- `[id]` 动态段、`[...slug]` 捕获所有段。
- **默认是 Server Component**；用 `useState`/事件/Tauri `invoke` 的页面必须首行 `"use client"`。

### Tauri 静态导出下的额外约束（重要）

因 `next.config.ts` 为 `output: "export"`，运行时**没有 Node 服务器**：

1. **`route.ts`（API 路由）不能用**——它需要服务器。调后端走 `lib/api/client.ts`，
   调本机能力走 `lib/tauri/commands.ts`（Rust）。
2. **动态路由 `[id]` 必须构建期可穷举**，需配 `generateStaticParams()`。若 id 是运行时才知道
   （歌单/曲目 id 多半如此），**不要用 `/playlist/[id]` 路径路由**，改用查询参数
   `/playlist?id=123`（`useSearchParams` 读）或把 id 存进 Zustand、页面不变只换内容。
3. **Server Component 的「服务端」其实是构建期**；真正的动态数据基本在客户端取，
   所以本 app 多数页面会是 `"use client"`。

### 推荐布局示例

```
app/
├── layout.tsx          # 根布局：<html>/<body> + 全局播放器底栏（跨页面常驻）
├── page.tsx            # 首页 /
├── globals.css
├── library/page.tsx    # 本地曲库 /library
├── search/page.tsx     # 搜索 /search
└── settings/page.tsx   # 设置 /settings
```

## 命名规范

- **组件文件**：`PascalCase.tsx`（如 `PlayerBar.tsx`），默认导出同名组件。
- **hooks**：`useXxx.ts`（如 `useAudio.ts`）。
- **store**：`xxx.ts`，导出 `useXxxStore`（如 `stores/player.ts` → `usePlayerStore`）。
- **工具/封装**：`camelCase.ts`（如 `client.ts`、`commands.ts`）。
- **类型**：接口/类型用 `PascalCase`（如 `Track`）。

## 导入别名

`tsconfig.json` 已配置 `@/*` → 项目根目录。统一用别名导入，不要写 `../../..`：

```ts
import { greet } from "@/lib/tauri/commands";
import { usePlayerStore } from "@/stores/player";
import type { Track } from "@/features/player/types";
import { env } from "@/config/env";
```

## 两条核心约定

1. **调用 Rust 一律走 `lib/tauri/commands.ts`**：组件里不裸写 `invoke("xxx")`，
   而是在 `commands.ts` 加一个具名、带类型的函数再调用。命令名集中管理、类型统一。
   （示例见 `app/page.tsx` 调用 `greet`。）

2. **读环境变量一律走 `config/env.ts`**：不在业务代码里裸写 `process.env.XXX`。
   前端要读的变量必须带 `NEXT_PUBLIC_` 前缀；敏感密钥不要进前端 env，放 Rust 端。

## 新代码该放哪？（决策速查）

- 一个新页面 → `app/<route>/page.tsx`
- 一个只有某功能用的组件 → `features/<功能>/components/`
- 一个哪都能用的按钮/输入框 → `components/ui/`
- 一段要跨页面共享的状态 → `stores/`
- 一个调 Rust 的新命令 → 先在 `src-tauri` 写 `#[tauri::command]`，再在 `lib/tauri/commands.ts` 加封装
- 一个调后端 HTTP 的请求 → 用 `lib/api/client.ts` 的 `apiFetch`
- 一个纯函数工具 → `lib/utils.ts`
