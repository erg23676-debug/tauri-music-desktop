use axum::{
    extract::Query,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use serde::Deserialize;
use tower_http::cors::{Any, CorsLayer};

/// 启动代理服务器
pub async fn start_server() {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/cover", get(handle_cover))
        .route("/api/audio", get(handle_audio))
        .layer(cors);

    let listener = tokio::net::TcpListener::bind("127.0.0.1:3030")
        .await
        .expect("Failed to bind proxy server");

    println!("[proxy] 代理服务器启动在 http://127.0.0.1:3030");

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
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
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
        return (StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR), "Upstream error").into_response();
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
            return (StatusCode::INTERNAL_SERVER_ERROR, "Read response failed").into_response();
        }
    };

    let mut headers = HeaderMap::new();
    headers.insert("Content-Type", content_type.parse().unwrap());
    headers.insert("Access-Control-Allow-Origin", "*".parse().unwrap());
    headers.insert("Cross-Origin-Resource-Policy", "cross-origin".parse().unwrap());
    headers.insert("Cache-Control", "public, max-age=86400".parse().unwrap());

    (headers, body).into_response()
}

/// 音频流代理
async fn handle_audio(Query(params): Query<AudioParams>) -> Response {
    let url = params.url;

    // 校验 URL
    if !url.starts_with("http://") && !url.starts_with("https://") {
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
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .header("Referer", referer)
        .send()
        .await
    {
        Ok(resp) => resp,
        Err(e) => {
            eprintln!("[proxy] 音频请求失败: {}", e);
            return (StatusCode::INTERNAL_SERVER_ERROR, "Request failed").into_response();
        }
    };

    let status = response.status();
    if !status.is_success() {
        return (StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR), "Upstream error").into_response();
    }

    let content_type = audio_content_type(&url, &response);

    let body = match response.bytes().await {
        Ok(bytes) => bytes,
        Err(e) => {
            eprintln!("[proxy] 读取音频响应失败: {}", e);
            return (StatusCode::INTERNAL_SERVER_ERROR, "Read response failed").into_response();
        }
    };

    let mut headers = HeaderMap::new();
    headers.insert("Content-Type", content_type.parse().unwrap());
    headers.insert("Access-Control-Allow-Origin", "*".parse().unwrap());
    headers.insert("Accept-Ranges", "bytes".parse().unwrap());

    (headers, body).into_response()
}

/// 根据 URL 推断音频 Content-Type
fn audio_content_type(url: &str, response: &reqwest::Response) -> String {
    // 先从扩展名推断
    if url.ends_with(".flac") {
        return "audio/flac".to_string();
    }
    if url.ends_with(".mp3") {
        return "audio/mpeg".to_string();
    }
    if url.ends_with(".m4a") || url.ends_with(".mp4") {
        return "audio/mp4".to_string();
    }
    if url.ends_with(".ogg") {
        return "audio/ogg".to_string();
    }
    if url.ends_with(".wav") {
        return "audio/wav".to_string();
    }

    // 从响应头获取
    response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("audio/mpeg")
        .to_string()
}
