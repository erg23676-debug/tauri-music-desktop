# Tauri Rust 后端实现进度

## 概述

本文档记录 `backend-architecture.md` 中设计的各模块实现进度。

---

## 已完成模块

### 1.0 用户信息获取 ✅

**完成时间：** 2026/06/29

**实现内容：**

| 音源 | API 端点 | 返回信息 |
|------|----------|----------|
| 网易云 | `https://music.163.com/api/nuser/account/get` | userId, nickname, avatar, vipType |
| QQ 音乐 | `https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg` | uin, nick, headpic, vipType |

**Tauri 命令：**
- `get_user_info(provider)` - 获取用户信息，返回 `UserInfo` 结构体

**前端显示：**
- 登录成功后自动获取并显示用户头像和昵称
- 显示 VIP 等级标签（VIP/SVIP/无VIP）

**文件变更：**
| 文件 | 变更 |
|------|------|
| `src-tauri/src/api.rs` | 新增：用户信息获取 API |
| `src-tauri/src/lib.rs` | 添加 `get_user_info` 命令 |
| `lib/tauri/commands.ts` | 添加 `getUserInfo` 函数和 `UserInfo` 接口 |
| `app/(main)/home/page.tsx` | 显示用户头像、昵称、VIP 标签 |

---

### 1.1 内置浏览器登录功能 ✅

**完成时间：** 2026/06/29

**实现方案：**

1. 前端调用 `invoke("open_login", { provider })` 打开登录窗口
2. Rust 端创建新 WebView 窗口，直接加载第三方登录页面（网易云/QQ音乐）
3. Rust 端启动后台轮询任务，每 2 秒通过 `window.cookies()` API 读取所有 Cookie（**包括 HttpOnly**）
4. 检测到登录 Cookie 后，自动保存并发送 `login:completed` 事件、关闭登录窗口
5. 前端收到事件后更新登录状态

**关键技术突破：**
- `document.cookie` **无法读取 HttpOnly Cookie**，导致之前获取不到 `MUSIC_U` 等关键 Cookie
- Tauri 2.x 的 `WebviewWindow::cookies()` API 能读取**所有 Cookie（包括 HttpOnly）**
- 参考 Mineradio 项目的 Electron `session.cookies.get({})` 实现

**检测逻辑：**
| 音源 | 检测条件 |
|------|----------|
| 网易云 | Cookie 中存在 `MUSIC_U` |
| QQ 音乐 | Cookie 中存在 `uin` 且存在 `qm_keyst` / `qqmusic_key` / `music_key` |

**文件变更：**
| 文件 | 变更 |
|------|------|
| `src-tauri/src/lib.rs` | 重写：使用 `window.cookies()` API 读取所有 Cookie（包括 HttpOnly） |
| `src-tauri/src/cookie.rs` → `cookie_store.rs` | 重命名模块，避免与 `cookie` crate 冲突 |
| `src-tauri/Cargo.toml` | 添加 `tokio`（time features）、`reqwest`（cookies）依赖 |
| `src-tauri/capabilities/default.json` | 添加 `login-*` 窗口权限、事件权限 |
| `lib/tauri/login-window.ts` | 简化为调用 `open_login` + 监听事件 |
| `lib/tauri/commands.ts` | 添加 `saveCookie`、`getCookie`、`MusicProvider` |
| `app/(main)/home/page.tsx` | 添加登录按钮，自动检测 Cookie |
| `public/login.html` | 已删除（不再需要） |

---

### 1.2 Cookie 存储模块 (`cookie.rs`) ✅

**完成时间：** 2026/06/29

**实现内容：**

#### 核心功能

| 功能 | 状态 | 说明 |
|------|------|------|
| Cookie 文件路径管理 | ✅ | 通过 `dirs::data_dir()` 获取 Application Support 目录 |
| Cookie 清洗逻辑 | ✅ | 支持字符串/数组/对象三种输入格式 |
| QQ Cookie 特殊处理 | ✅ | wxuin/qqmusic_uin/p_uin → uin 归一化 |
| Cookie 属性过滤 | ✅ | 过滤 path/domain/expires 等属性 |
| Cookie 持久化 | ✅ | 写入 `{provider}.cookie` 文件 |
| Cookie 读取 | ✅ | 从文件读取，不存在时返回空字符串 |
| 内置浏览器登录 | ✅ | 打开 WebView 加载第三方页面，自动检测 Cookie |

#### Tauri Commands

| 命令 | 参数 | 返回值 | 状态 |
|------|------|--------|------|
| `save_cookie` | `provider: String, cookie_text: String` | `Result<(), String>` | ✅ |
| `get_cookie` | `provider: String` | `Result<String, String>` | ✅ |

#### Cookie 存储路径

```
macOS:   ~/Library/Application Support/com.taurimusic.app/{provider}.cookie
Windows: C:\Users\{user}\AppData\Roaming\com.taurimusic.app\{provider}.cookie
Linux:   ~/.local/share/com.taurimusic.app/{provider}.cookie
```

#### 测试覆盖

| 测试用例 | 状态 | 说明 |
|----------|------|------|
| 字符串格式清洗 | ✅ | `"key1=val1; key2=val2; Path=/"` → `"key1=val1; key2=val2"` |
| 数组格式清洗 | ✅ | `["key1=val1; Path=/", "key2=val2"]` → `"key1=val1; key2=val2"` |
| 对象格式清洗 | ✅ | `{ name: "key1", value: "val1" }` → `"key1=val1"` |
| QQ Cookie 归一化 | ✅ | wxuin → uin 转换 |
| QQ Cookie 前导零处理 | ✅ | `uin=00012345` → `uin=12345` |

#### 文件变更

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `src-tauri/Cargo.toml` | 修改 | 添加 `dirs = "5"` 依赖 |
| `src-tauri/src/cookie.rs` | 新增 | Cookie 存储与清洗模块 |
| `src-tauri/src/lib.rs` | 修改 | 集成 cookie 模块，注册 Tauri Commands |

---

## 待实现模块

### 2. 本地代理服务器 (`proxy.rs`) ⏳

**状态：** 待实现

**设计要点：**
- axum HTTP 服务器绑定 `127.0.0.1:3030`
- `GET /api/cover?url=<encoded_url>` - 封面图片代理
- `GET /api/audio?url=<encoded_url>` - 音频流代理（支持 Range）
- CORS 头注入

### 3. 多音源 API 适配器 (`api/`) ⏳

**状态：** 待实现

**子模块：**
- `api/mod.rs` - 统一请求入口 + ProviderConfig
- `api/qq.rs` - QQ 音乐适配器
- `api/netease.rs` - 网易云音乐适配器

**核心功能：**
- `music_request(provider, url, method, body)` 统一请求入口
- Cookie 注入到请求头
- 质量候选探测（从高到低）
- 播放限制分类

---

## 前端对接

### 已可用的 Commands

```typescript
// 保存 Cookie
invoke("save_cookie", { provider: "qq", cookieText: "..." })

// 获取 Cookie
invoke("get_cookie", { provider: "qq" })
```

### 待实现的 Commands

```typescript
// 统一音源请求（待 api 模块实现后可用）
invoke("music_request", { provider: "qq", url: "...", method: "POST", body: "..." })
```

---

## 依赖变更记录

| Crate | 版本 | 用途 | 添加时间 |
|-------|------|------|----------|
| `dirs` | 5 | 获取 Application Support 目录 | 2026/06/29 |
| `reqwest` | 0.13.4 | HTTP 客户端（cookies feature） | 2026/06/29 |
| `tokio` | 1 | 异步运行时（time features） | 2026/06/29 |
| `axum` | - | 本地代理服务器 | 待添加 |
| `tower-http` | - | CORS 支持 | 待添加 |

---

## 下一步计划

1. **实现 proxy.rs** - 本地代理服务器
   - 添加 `axum`, `tower-http` 依赖
   - 实现封面代理 `/api/cover`
   - 实现音频流代理 `/api/audio`
   - 在 `lib.rs` 的 `.setup()` 中启动代理服务

2. **实现 api/mod.rs** - 统一请求入口
   - 添加 `reqwest` 依赖
   - 定义 `ProviderConfig` 结构体
   - 实现 `music_request()` 函数

3. **实现 api/qq.rs** - QQ 音乐适配器
   - QQ 音乐 API 端点封装
   - 质量候选探测
   - 播放限制分类

4. **实现 api/netease.rs** - 网易云音乐适配器
   - 网易云 API 端点封装
   - 二维码登录流程
   - 质量候选探测

---

## 注意事项

1. **Cookie 安全性**
   - Cookie 文件仅存储在用户本地 Application Support 目录
   - 使用系统默认文件权限，仅当前用户可读写
   - 通过 Tauri Command 访问，前端不直接操作文件系统

2. **错误处理**
   - 所有 Tauri Command 返回 `Result<T, String>`
   - 错误信息格式：`[模块名] 具体错误描述`

3. **扩展性**
   - 新增音源只需创建新的 `{provider}.rs` 文件
   - Cookie 文件自动通过 `{provider}.cookie` 命名规则管理
