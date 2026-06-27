# 目录结构规范

本项目是 **Tauri 2 + Next.js 15（App Router）+ TypeScript** 的桌面音乐应用。
前端采用 **混合组织方式**：全局通用代码按类型分层（`components/`、`lib/`、`hooks/`），
业务功能按模块自含（`features/`）。全局状态用 **Zustand**。

> 关键约束：Tauri 把前端当静态文件打包（`next.config.ts` 里 `output: "export"`），
> 运行时**没有 Node 服务器**。所有页面实际都是客户端代码，用到浏览器 API / 状态 /
> Tauri `invoke` 的组件必须加 `"use client"`。

## 目录总览

```
tauri-demo/
├── app/                    # 【路由层】Next.js App Router：只放页面、布局、路由
│   ├── layout.tsx          #   根布局（<html>/<body>、metadata、引入 globals.css）
│   ├── page.tsx            #   首页
│   └── globals.css         #   全局样式 + Tailwind 入口
│
├── components/             # 【全局通用组件】无业务语义、可跨功能复用
│   └── ui/                 #   基础 UI 原子组件（Button、Slider、Icon...）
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
├── public/               # 静态资源（图标、SVG），按 / 绝对路径引用
└── src-tauri/            # 【Rust 后端】命令、配置、图标（前端迁移不动这里）
    └── src/lib.rs         #   #[tauri::command] 定义处
```

## 各目录职责与放置规则

| 目录 | 放什么 | 不放什么 |
|---|---|---|
| `app/` | 路由、页面、布局 | 复杂业务逻辑、可复用组件（抽到 `features/` 或 `components/`） |
| `components/` | 无业务含义、纯展示、可跨功能复用的组件 | 绑定了某功能数据/状态的组件（放该功能的 `features/*/components/`） |
| `features/<功能>/` | 某个业务功能自己的组件、hooks、类型 | 别的功能也要用的东西（提升到全局 `components/`、`hooks/`、`types/`） |
| `stores/` | 跨页面共享的全局状态 | 只在单个组件内的局部状态（用 `useState`） |
| `lib/` | 与业务无关的底层封装（HTTP、invoke、工具） | 业务逻辑 |
| `config/` | 环境变量出口、全局常量 | 逻辑代码 |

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
