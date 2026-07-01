use axum::{
    body::Body,
    extract::Query,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use futures::StreamExt;
use serde::Deserialize;
use tower_http::cors::{Any, CorsLayer};

/// 启动代理服务器
pub async fn start_server() {
    eprintln!("[proxy] 正在启动代理服务器...");

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/cover", get(handle_cover))
        .route("/api/audio", get(handle_audio))
        .route("/api/audio", axum::routing::options(handle_audio_options))
        .layer(cors);

/// 处理音频请求的 OPTIONS 预检请求
async fn handle_audio_options() -> Response {
    let mut headers = HeaderMap::new();
    headers.insert("Access-Control-Allow-Origin", "*".parse().unwrap());
    headers.insert("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS".parse().unwrap());
    headers.insert("Access-Control-Allow-Headers", "*".parse().unwrap());
    headers.insert("Access-Control-Max-Age", "86400".parse().unwrap());
    (headers, StatusCode::NO_CONTENT).into_response()
}

    // 尝试绑定端口，如果失败则尝试其他端口
    let ports_to_try = [3030, 3031, 3032, 3033, 3034];
    let mut listener = None;

    for port in ports_to_try.iter() {
        match tokio::net::TcpListener::bind(format!("127.0.0.1:{}", port)).await {
            Ok(l) => {
                eprintln!("[proxy] ✓ 代理服务器已启动，监听 127.0.0.1:{}", port);
                listener = Some(l);
                break;
            }
            Err(e) => {
                eprintln!("[proxy] 端口 {} 被占用: {}", port, e);
            }
        }
    }

    let listener = listener.expect("所有端口都被占用，无法启动代理服务器");

    axum::serve(listener, app)
        .await
        .expect("Failed to start proxy server");
}

/// 封面代理请求参数
#[derive(Deserialize)]
struct CoverParams {
    url: String,
}

/// 音频代理请求参数
#[derive(Deserialize)]
struct AudioParams {
    url: String,
}

/// 封面图片代理
async fn handle_cover(Query(params): Query<CoverParams>) -> Response {
    let url = params.url;

    // 校验 URL
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return (StatusCode::BAD_REQUEST, "Invalid URL").into_response();
    }

    let client = reqwest::Client::new();
    let response = match client
        .get(&url)
        .header(
            "User-Agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        )
        .header("Referer", "https://music.163.com/")
        .send()
        .await
    {
        Ok(resp) => resp,
        Err(e) => {
            eprintln!("[proxy] 封面请求失败: {}", e);
            return (StatusCode::INTERNAL_SERVER_ERROR, "Request failed").into_response();
        }
    };

    let status = response.status();
    if !status.is_success() {
        return (
            StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
            "Upstream error",
        )
            .into_response();
    }

    let content_type = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("image/jpeg")
        .to_string();

    let body = match response.bytes().await {
        Ok(bytes) => bytes,
        Err(e) => {
            eprintln!("[proxy] 读取封面响应失败: {}", e);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                "Read response failed",
            )
                .into_response();
        }
    };

    let mut headers = HeaderMap::new();
    headers.insert("Content-Type", content_type.parse().unwrap());
    headers.insert("Access-Control-Allow-Origin", "*".parse().unwrap());
    headers.insert(
        "Cross-Origin-Resource-Policy",
        "cross-origin".parse().unwrap(),
    );
    headers.insert("Cache-Control", "public, max-age=86400".parse().unwrap());

    (headers, body).into_response()
}

/// 音频流代理
///
/// 实现流式转发，同时将数据送入频谱分析器
async fn handle_audio(Query(params): Query<AudioParams>) -> Response {
    let url = params.url.clone();

    eprintln!("[proxy] 收到音频请求: {}", &url[..url.len().min(100)]);

    // 校验 URL
    if !url.starts_with("http://") && !url.starts_with("https://") {
        eprintln!("[proxy] ✗ 无效的 URL");
        return (StatusCode::BAD_REQUEST, "Invalid URL").into_response();
    }

    // 根据 URL host 动态设置 Referer
    let referer = if url.contains("qq.com") || url.contains("qpic.cn") {
        "https://y.qq.com/"
    } else {
        "https://music.163.com/"
    };

    let client = reqwest::Client::new();
    let response = match client
        .get(&url)
        .header(
            "User-Agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        )
        .header("Referer", referer)
        .send()
        .await
    {
        Ok(resp) => resp,
        Err(e) => {
            eprintln!("[proxy] ✗ 音频请求失败: {}", e);
            return (StatusCode::INTERNAL_SERVER_ERROR, "Request failed").into_response();
        }
    };

    let status = response.status();
    if !status.is_success() {
        eprintln!("[proxy] ✗ 上游返回错误: {}", status);
        return (
            StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
            "Upstream error",
        )
            .into_response();
    }

    eprintln!("[proxy] ✓ 音频请求成功: {}", status);

    let content_type = audio_content_type(&url, &response);

    // 获取 Content-Length（如果存在）
    let content_length = response
        .headers()
        .get("content-length")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    eprintln!("[proxy] 开始音频代理...");

    // 获取流式数据
    let stream = response.bytes_stream();

    // 创建流式响应
    let stream = stream.map(move |chunk_result| {
        match chunk_result {
            Ok(chunk) => Ok(chunk),
            Err(e) => {
                eprintln!("[proxy] 流读取错误: {}", e);
                Err(e)
            }
        }
    });

    // 构建响应头
    let mut headers = HeaderMap::new();
    headers.insert("Content-Type", content_type.parse().unwrap());
    headers.insert("Access-Control-Allow-Origin", "*".parse().unwrap());
    headers.insert("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS".parse().unwrap());
    headers.insert("Access-Control-Allow-Headers", "*".parse().unwrap());
    headers.insert("Access-Control-Expose-Headers", "Content-Length, Content-Range".parse().unwrap());
    headers.insert("Accept-Ranges", "bytes".parse().unwrap());
    headers.insert("Cross-Origin-Resource-Policy", "cross-origin".parse().unwrap());

    // 保留 Content-Length（如果存在）
    if let Some(ref len) = content_length {
        if let Ok(val) = len.parse() {
            headers.insert("Content-Length", val);
        }
    }

    eprintln!("[proxy] 返回音频流: Content-Type={}, Content-Length={:?}",
        content_type, content_length);

    (headers, Body::from_stream(stream)).into_response()
}

/// 根据 URL 和响应头推断音频 Content-Type
fn audio_content_type(url: &str, response: &reqwest::Response) -> String {
    // 1. 从响应头获取（优先级最高）
    if let Some(content_type) = response.headers().get("content-type") {
        if let Ok(ct) = content_type.to_str() {
            let ct_lower = ct.to_lowercase();
            // 如果是音频类型，直接返回
            if ct_lower.starts_with("audio/") {
                // 统一使用 audio/mpeg，确保兼容性
                return "audio/mpeg".to_string();
            }
            // 如果是明确的非音频类型，继续推断
            if !ct_lower.contains("octet-stream") && !ct_lower.contains("binary") {
                // 不是音频类型，继续推断
            }
        }
    }

    // 2. 从 URL 扩展名推断
    let url_lower = url.to_lowercase();
    if url_lower.contains(".flac") {
        return "audio/mpeg".to_string(); // 统一使用 audio/mpeg
    }
    if url_lower.contains(".mp3") {
        return "audio/mpeg".to_string();
    }
    if url_lower.contains(".m4a") || url_lower.contains(".mp4") {
        return "audio/mpeg".to_string(); // 统一使用 audio/mpeg
    }
    if url_lower.contains(".ogg") {
        return "audio/mpeg".to_string(); // 统一使用 audio/mpeg
    }
    if url_lower.contains(".wav") {
        return "audio/mpeg".to_string(); // 统一使用 audio/mpeg
    }

    // 3. 从 URL 路径推断（网易云音乐）
    if url.contains("music.126.net") || url.contains("music.163.com") {
        return "audio/mpeg".to_string();
    }

    // 4. 默认使用 audio/mpeg
    "audio/mpeg".to_string()
}
