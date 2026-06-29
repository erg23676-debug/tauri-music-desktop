# Tauri Rust 后端架构设计

## 概述

本文档描述将 `server.js`（Node.js 后端，4229 行）移植到 Tauri Rust 后端的架构设计。核心模块：**Cookie 持久化**、**本地代理服务器**、**多音源 API 适配器**。

支持的音源：
- **QQ 音乐** (`qq`) — y.qq.com
- **网易云音乐** (`netease`) — music.163.com

原 Node.js 依赖 `NeteaseCloudMusicApi` 模块处理网易云 API；Rust 端需自行实现等价 HTTP 调用。

## 技术栈

| 用途 | Crate | 说明 |
|------|-------|------|
| HTTP 客户端 | `reqwest` | 流式响应、Range 请求、自定义 Header |
| 本地代理服务器 | `axum` | 轻量路由，绑定 `127.0.0.1:3030` |
| 异步运行时 | `tokio` | Tauri 已内置 |
| 路径管理 | `dirs` | 获取 Application Support 目录 |
| CORS | `tower-http` | 代理响应头注入 |
| 序列化 | `serde` / `serde_json` | Command 参数与返回值 |

## 模块架构

```
┌─────────────────────────────────────────────────────────┐
│                      Frontend (Next.js)                  │
│                                                         │
│  ┌──────────────┐   invoke()   ┌──────────────────────┐ │
│  │ lib/tauri/    │ ──────────► │ Tauri Commands       │ │
│  │ commands.ts   │             │ save_cookie          │ │
│  │               │ ◄────────── │ get_cookie           │ │
│  └──────────────┘              │ music_request        │ │
│                                └──────────────────────┘ │
│  ┌──────────────┐   fetch()    ┌──────────────────────┐ │
│  │ <audio>       │ ──────────► │ Local Proxy :3030    │ │
│  │ <img> / Canvas│             │ /api/cover           │ │
│  │               │ ◄────────── │ /api/audio           │ │
│  └──────────────┘              └──────────────────────┘ │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│                   Tauri Rust 主进程                      │
│                                                         │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────┐  │
│  │ cookie.rs   │  │ proxy.rs     │  │ api.rs         │  │
│  │             │  │              │  │                │  │
│  │ 读写 .cookie│  │ axum Router  │  │ qq.rs          │  │
│  │ 清洗 Cookie │  │ /api/cover   │  │ netease.rs     │  │
│  │ 多格式解析  │  │ /api/audio   │  │ Cookie 注入    │  │
│  └──────┬──────┘  └──────┬───────┘  └───────┬────────┘  │
│         │                │                  │           │
│         ▼                ▼                  ▼           │
│  ┌─────────────────────────────────────────────────────┐│
│  │                   lib.rs (入口)                      ││
│  └─────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────┘
```

## 目录结构

```
src-tauri/
├── Cargo.toml
├── tauri.conf.json
├── capabilities/
│   └── default.json
└── src/
    ├── main.rs          # 入口
    ├── lib.rs           # Tauri Builder + 模块集成
    ├── cookie.rs        # Cookie 存储与清洗
    ├── proxy.rs         # 本地 HTTP 代理服务器
    └── api/
        ├── mod.rs       # 统一请求入口 + ProviderConfig
        ├── qq.rs        # QQ 音乐适配器
        └── netease.rs   # 网易云音乐适配器
```

---

## 模块一：Cookie 存储 (`cookie.rs`)

### 职责

- 在用户 AppData 目录下持久化 Cookie 文件
- 清洗原始 Cookie（支持多种输入格式）
- 提供 Tauri Command 供前端读写

### 存储路径

通过 `dirs::data_dir()` 获取基础路径，拼接应用 identifier：

```
macOS:   ~/Library/Application Support/com.taurimusic.app/{provider}.cookie
Windows: C:\Users\{user}\AppData\Roaming\com.taurimusic.app\{provider}.cookie
Linux:   ~/.local/share/com.taurimusic.app/{provider}.cookie
```

| Provider | 文件名 | 来源 |
|----------|--------|------|
| QQ 音乐 | `qq.cookie` | y.qq.com |
| 网易云音乐 | `netease.cookie` | music.163.com |

### Cookie 清洗逻辑

对应原 `server.js` 的 `normalizeCookieHeader` + `collectCookieInput` + `collectCookiePair`。

**需要处理三种输入格式：**

1. **字符串**（最常见）：`"key1=val1; key2=val2; Path=/; Domain=.qq.com"`
2. **数组**（HTTP Set-Cookie 头）：`["key1=val1; Path=/", "key2=val2; Domain=.qq.com"]`
3. **对象**（浏览器 Cookie API）：`{ name: "key1", value: "val1" }` 或 `{ key1: { value: "val1" } }`

**清洗流程：**

```
collectCookieInput(input, picked: Map)
  ├─ 数型 → 递归处理每个元素
  ├─ 对象 → 提取 name/value 对
  └─ 字符串 → 按 \n 分行 → 按 ; 分段 → 提取 key=value

collectCookiePair(picked, key, value)
  ├─ key 为空 → 跳过
  ├─ key 在 COOKIE_ATTRIBUTE_NAMES 中 → 跳过（过滤属性）
  └─ 写入 picked Map（同 key 后者覆盖）
```

**过滤属性集合：**
```
path, domain, expires, max-age, samesite, secure, httponly
```

**输出格式：** `"key1=val1; key2=val2; ..."`

### QQ Cookie 特殊处理

对应原 `server.js` 的 `normalizeQQCookieInput`，QQ Cookie 需要额外归一化：

- `login_type === 2`（微信登录）时：`wxuin` → `uin`
- `qqmusic_uin` / `p_uin` → `uin`
- `uin` 值标准化（去除前导零等）

### Tauri Commands

```rust
#[tauri::command]
fn save_cookie(provider: String, cookie_text: String) -> Result<(), String>

#[tauri::command]
fn get_cookie(provider: String) -> Result<String, String>
```

### 错误处理

| 场景 | 处理 |
|------|------|
| 目录不存在 | 自动 `create_dir_all` |
| 文件不存在（读取时） | 返回空字符串 `""` |
| 文件读写权限错误 | 返回 `Err(String)` 给前端 |

---

## 模块二：本地代理服务器 (`proxy.rs`)

### 职责

- 在 Tauri 启动时 spawn 一个 `axum` HTTP 服务，绑定 `127.0.0.1:3030`
- 为前端提供跨域图片代理和音频流代理

### 启动方式

在 `lib.rs` 的 `.setup()` hook 中通过 `tokio::spawn` 启动：

```rust
.setup(|_app| {
    tokio::spawn(proxy::start_server());
    Ok(())
})
```

### 路由设计

#### `GET /api/cover?url=<encoded_url>`

代理专辑封面图片，添加 CORS 头，供前端 Canvas 跨域提取像素。

对应原 `server.js` 第 4153-4178 行。

```
前端 <img src="http://localhost:3030/api/cover?url=https://...">
  → axum handler
  → reqwest GET 目标 URL（UA + Referer: https://music.163.com/）
  → 流式转发响应 body
  → 响应头注入:
      Content-Type: 保留上游
      Access-Control-Allow-Origin: *
      Cross-Origin-Resource-Policy: cross-origin
      Cache-Control: public, max-age=86400
      Content-Length: 保留上游
```

**错误处理：**
- `url` 参数缺失或非 http(s) → `400`
- 上游请求失败 → `500`

#### `GET /api/audio?url=<encoded_url>`

代理音频流，支持 Range 请求，确保 `<audio>` 标签可拖动进度条。

对应原 `server.js` 第 4181-4201 行 + `audioProxyHeadersFor` 函数。

```
前端 <audio src="http://localhost:3030/api/audio?url=https://cdn...">
  → axum handler
  → 根据 URL host 动态设置 Referer：
      含 qq.com / qpic.cn → Referer: https://y.qq.com/
      其他               → Referer: https://music.163.com/
  → 转发请求头 Range（如有）
  → 流式转发响应
  → 响应头注入:
      Content-Type: 根据扩展名推断（.flac/.mp3/.m4a/.ogg/.wav）
      Access-Control-Allow-Origin: *
      Accept-Ranges: bytes
      Content-Length: 保留上游
      Content-Range: 保留上游（如有）
```

**Content-Type 推断逻辑：**

| 扩展名 | MIME |
|--------|------|
| `.flac` | `audio/flac` |
| `.mp3` | `audio/mpeg` |
| `.m4a` / `.mp4` | `audio/mp4` |
| `.ogg` | `audio/ogg` |
| `.wav` | `audio/wav` |
| 其他 | 保留上游 `Content-Type`，默认 `audio/mpeg` |

### CORS 预检

对 `/api/cover` 和 `/api/audio` 添加 `tower_http::cors::CorsLayer`，允许任意来源的 `GET` / `OPTIONS` 请求。

---

## 模块三：多音源 API 适配器 (`api/`)

### 职责

- 为每个音源构建独立的 `reqwest::Client`，配置对应的 User-Agent、Referer、Cookie
- 提供统一的请求入口，通过 `provider` 参数路由到对应音源
- 封装各音源的 API 差异，对前端透明

### 音源配置 (`api/mod.rs`)

```rust
struct ProviderConfig {
    provider: &'static str,
    referer: &'static str,
    user_agent: &'static str,
}

const QQ_CONFIG: ProviderConfig = ProviderConfig {
    provider: "qq",
    referer: "https://y.qq.com/",
    user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ...",
};

const NETEASE_CONFIG: ProviderConfig = ProviderConfig {
    provider: "netease",
    referer: "https://music.163.com/",
    user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ...",
};
```

### 统一请求入口

```rust
pub async fn music_request(
    provider: &str,     // "qq" | "netease"
    url: &str,
    method: &str,       // "GET" | "POST"
    body: Option<String>,
) -> Result<String, String>
```

**流程：**
1. 根据 `provider` 选择对应 `ProviderConfig` 和适配器模块
2. 调用 `cookie::get_cookie(provider)` 获取本地 Cookie
3. 构建带 Cookie + UA + Referer 的 `reqwest::Client`
4. 发起请求，返回响应 body
5. 错误统一转为 `Err(String)` 传递给前端

---

### QQ 音乐适配器 (`api/qq.rs`)

对应原 `server.js` 第 1752-2589 行。

#### 核心 API 端点

| 端点 | URL | 说明 |
|------|-----|------|
| musicu | `https://u.y.qq.com/cgi-bin/musicu.fcg` | 通用 POST 接口（歌曲详情/播放链接） |
| smartbox | `https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg` | 搜索联想 |
| profile | `https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg` | 用户信息 |
| created_diss | `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss` | 用户创建歌单 |
| profile_order | `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg` | 用户收藏歌单 |
| diss_detail | `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg` | 歌单详情 |

#### Cookie 认证字段

| 字段 | 说明 |
|------|------|
| `uin` / `qqmusic_uin` / `p_uin` / `wxuin` | 用户 ID |
| `qm_keyst` / `qqmusic_key` / `music_key` | 音乐密钥（播放授权） |
| `p_skey` / `skey` / `wxskey` | 会话密钥 |
| `psrf_qqaccess_token` / `psrf_qqrefresh_token` | OAuth Token |

#### 质量候选

对应原 `server.js` 第 1560-1565 行：

```rust
const QQ_QUALITY_CANDIDATES: &[(&str, &str, &str)] = &[
    ("RS01", ".flac", "Hi-Res FLAC"),
    ("F000", ".flac", "无损 FLAC"),
    ("M800", ".mp3",  "320k MP3"),
    ("M500", ".mp3",  "128k MP3"),
    ("C400", ".m4a",  "AAC/M4A"),
];
```

播放链接探测：从高质量到低质量依次尝试，第一个返回有效 URL 的即采用。

#### 封面/头像 URL 构造

```rust
fn qq_album_cover(album_mid: &str, size: u32) -> String {
    // https://y.qq.com/music/photo_new/T002R{size}x{size}M000{album_mid}.jpg?max_age=2592000
}

fn qq_singer_avatar(singer_mid: &str, size: u32) -> String {
    // https://y.qq.com/music/photo_new/T001R{size}x{size}M000{singer_mid}.jpg?max_age=2592000
}
```

#### 播放限制分类

对应原 `server.js` `classifyQQPlaybackRestriction`：

| 场景 | category | action |
|------|----------|--------|
| 未登录 | `login_required` | `login` |
| 缺少播放授权（code=104003） | `login_required` | `login` |
| 版权/版本限制（code=104003） | `copyright_unavailable` | `switch_source` |
| VIP/付费/数字专辑 | `paid_required` | `upgrade` |
| 其他错误 | `copyright_unavailable` | `switch_source` |

---

### 网易云音乐适配器 (`api/netease.rs`)

对应原 `server.js` 使用的 `NeteaseCloudMusicApi` npm 模块。Rust 端需自行构造等价 HTTP 请求。

#### 核心 API 端点

| 端点 | URL | 说明 |
|------|-----|------|
| 搜索 | `https://music.163.com/api/search/get/web` | POST，参数 `s` / `type` / `limit` / `offset` |
| 云搜索 | `https://music.163.com/api/cloudsearch/pc` | 更丰富的搜索结果 |
| 歌曲详情 | `https://music.163.com/api/song/detail` | 参数 `ids` |
| 播放链接 | `https://music.163.com/song/enhance/player/url` | 参数 `ids` / `br` |
| 歌词 | `https://music.163.com/api/song/lyric` | 参数 `id` / `lv` |
| 推荐歌单 | `https://music.163.com/api/personalized` | 首页推荐 |
| 每日推荐 | `https://music.163.com/api/v3/discovery/recommend/songs` | 需登录 |
| 歌单详情 | `https://music.163.com/api/playlist/detail` | 参数 `id` |
| 歌单全部歌曲 | `https://music.163.com/api/playlist/track/all` | 参数 `id` / `limit` / `offset` |
| 用户歌单 | `https://music.163.com/api/user/playlist` | 参数 `uid` |
| 歌手详情 | `https://music.163.com/api/artist/head/info` | 参数 `id` |
| 歌手热门歌曲 | `https://music.163.com/api/artist/top/song` | 参数 `id` |
| 评论 | `https://music.163.com/api/v1/resource/comments/R_SO_4_{id}` | 歌曲评论 |
| 二维码登录 | `https://music.163.com/login/qr/key` / `create` / `check` | 扫码登录流程 |
| 登录状态 | `https://music.163.com/api/nuser/account/get` | 检查登录 |
| 喜欢歌曲 | `https://music.163.com/api/song/like` | 参数 `id` / `like` |
| 喜欢列表 | `https://music.163.com/api/song/like/list` | 参数 `uid` |

#### Cookie 认证字段

| 字段 | 说明 |
|------|------|
| `MUSIC_U` | 用户 Token（核心认证） |
| `__csrf` | CSRF Token |

#### 质量候选

对应原 `server.js` 第 1553-1558 行：

```rust
const NETEASE_QUALITY_CANDIDATES: &[(&str, u32, &str)] = &[
    ("jymaster", 1999000, "超清母带"),  // SVIP
    ("hires",    1999000, "高清臻音"),
    ("lossless", 1411000, "无损"),
    ("exhigh",   999000,  "极高"),
    ("standard", 128000,  "标准"),
];
```

播放链接探测：同样从高质量到低质量依次尝试。

#### 播放限制分类

对应原 `server.js` `classifyNeteasePlaybackRestriction`：

| 场景 | category | action |
|------|----------|--------|
| 未登录 | `login_required` | `login` |
| 试听片段（freeTrialInfo） | `trial_only` | `upgrade` |
| VIP 歌曲（fee=1） | `vip_required` | `upgrade` |
| 付费歌曲（fee=4/8） | `paid_required` | `purchase` |
| 版权不可用（code=404/403） | `copyright_unavailable` | `switch_source` |
| 其他 | `url_unavailable` | `login` 或 `switch_source` |

---

### 扩展设计

新增音源只需：
1. 在 `api/` 下新建 `new_source.rs`，实现客户端构建和请求逻辑
2. 在 `api/mod.rs` 中添加 `ProviderConfig` 常量
3. 在 `music_request()` 的 match 分支中注册新 provider
4. Cookie 文件自动通过 `{provider}.cookie` 命名规则管理

---

## Tauri Command 注册 (`lib.rs`)

```rust
mod cookie;
mod proxy;
mod api;

#[tauri::command]
fn save_cookie(provider: String, cookie_text: String) -> Result<(), String> {
    cookie::save_cookie(&provider, &cookie_text)
}

#[tauri::command]
fn get_cookie(provider: String) -> Result<String, String> {
    cookie::get_cookie(&provider)
}

#[tauri::command]
async fn music_request(
    provider: String,
    url: String,
    method: String,
    body: Option<String>,
) -> Result<String, String> {
    api::music_request(&provider, &url, &method, body).await
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|_app| {
            tokio::spawn(proxy::start_server());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            save_cookie,
            get_cookie,
            music_request
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

## 前端对接

### `lib/tauri/commands.ts` 新增

```typescript
export function saveCookie(provider: string, cookieText: string): Promise<void> {
  return invoke("save_cookie", { provider, cookieText });
}

export function getCookie(provider: string): Promise<string> {
  return invoke("get_cookie", { provider });
}

/** 统一音源请求，provider: "qq" | "netease" */
export function musicRequest(
  provider: string,
  url: string,
  method: string = "GET",
  body?: string,
): Promise<string> {
  return invoke("music_request", { provider, url, method, body });
}
```

### `config/env.ts` 新增

```typescript
export const env = {
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000",
  proxyBaseUrl: "http://localhost:3030",
} as const;
```

### 使用示例

```typescript
// 封面图（可跨域 Canvas 提取像素）
<img src={`${env.proxyBaseUrl}/api/cover?url=${encodeURIComponent(coverUrl)}`} />

// 音频播放（支持 Range 拖动进度条）
<audio src={`${env.proxyBaseUrl}/api/audio?url=${encodeURIComponent(audioUrl)}`} />

// QQ 音乐搜索
const result = await musicRequest("qq", "https://u.y.qq.com/cgi-bin/musicu.fcg", "POST", jsonBody);

// 网易云搜索
const result = await musicRequest("netease", "https://music.163.com/api/search/get/web", "POST", params);
```

---

## 与原 server.js 的对应关系

| server.js | Rust 模块 | 说明 |
|-----------|-----------|------|
| `normalizeCookieHeader` + `collectCookieInput` | `cookie::normalize_cookie_header` | Cookie 清洗 |
| `saveCookie` / `saveQQCookie` | `cookie::save_cookie` | Cookie 持久化 |
| `userCookie` / `qqCookie` 变量 | `cookie::get_cookie` | Cookie 读取 |
| `normalizeQQCookieInput` | `cookie::normalize_qq_cookie` | QQ Cookie 归一化 |
| `qqMusicRequest` | `api::qq::qq_music_request` | QQ API POST |
| `qqGetJSON` | `api::qq::qq_get_json` | QQ API GET |
| `qqSmartboxSearch` | `api::qq::qq_search` | QQ 搜索 |
| `getQQLoginInfo` | `api::qq::get_login_info` | QQ 登录状态 |
| `requestText` / `requestJson` | `api::request_text` | 通用 HTTP 请求 |
| `audioProxyHeadersFor` | `proxy::audio_upstream_headers` | 音频代理 Referer 动态切换 |
| `audioContentTypeForUrl` | `proxy::audio_content_type` | 音频 MIME 推断 |
| `/api/cover` handler | `proxy::handle_cover` | 封面代理 |
| `/api/audio` handler | `proxy::handle_audio` | 音频流代理 |
| `QQ_QUALITY_CANDIDATE_TEMPLATES` | `api::qq::QUALITY_CANDIDATES` | QQ 质量候选 |
| `NETEASE_QUALITY_CANDIDATES` | `api::netease::QUALITY_CANDIDATES` | 网易云质量候选 |
| `classifyQQPlaybackRestriction` | `api::qq::classify_playback_restriction` | QQ 播放限制分类 |
| `classifyNeteasePlaybackRestriction` | `api::netease::classify_playback_restriction` | 网易云播放限制分类 |

## 安全考量

| 项目 | 措施 |
|------|------|
| 代理服务器绑定 | 仅绑定 `127.0.0.1`，不暴露外网 |
| CSP | 当前 `tauri.conf.json` 中 CSP 为 null，可按需收紧 |
| Cookie 文件权限 | 使用系统默认文件权限，仅当前用户可读写 |
| URL 校验 | 代理路由对 `url` 参数做基本校验，拒绝非 http(s) 协议 |
| Tauri 权限 | Cookie 读写通过 Tauri Command 进行，不经由前端直接访问文件系统 |

## 错误处理策略

所有 Tauri Command 返回 `Result<T, String>`，错误信息统一格式：

```
[模块名] 具体错误描述
```

示例：
- `[cookie] failed to create data directory: Permission denied`
- `[proxy] upstream request failed: connection timed out`
- `[api] qq music request failed: 403 Forbidden`
- `[api] netease music request failed: 301 Moved Permanently`
