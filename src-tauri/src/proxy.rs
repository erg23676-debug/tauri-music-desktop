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
use tokio::sync::mpsc;
use tower_http::cors::{Any, CorsLayer};

use crate::analyzer::SPECTRUM_BUFFER;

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
            eprintln!("[proxy] 音频请求失败: {}", e);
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

    let content_type = audio_content_type(&url, &response);

    // 获取 Content-Length（如果存在）
    let content_length = response
        .headers()
        .get("content-length")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    // 创建 mpsc 通道，用于将数据发送给分析模块
    let (tx, mut rx) = mpsc::channel::<Vec<u8>>(1024);
    eprintln!("[proxy] 开始音频代理: {}", url);

    // 启动分析任务（后台运行，不影响主流程）
    tokio::spawn(async move {
        eprintln!("[analyzer] 分析任务启动");
        let mut buffer_data = Vec::new();
        let mut decoder: Option<crate::analyzer::decoder::StreamingDecoder> = None;
        let mut initialized = false;

        while let Some(chunk) = rx.recv().await {
            if !initialized {
                buffer_data.extend_from_slice(&chunk);
                eprintln!("[analyzer] 收到数据块: {} 字节, 总缓冲: {} 字节", chunk.len(), buffer_data.len());

                // 收集足够的数据来初始化解码器（需要至少 8KB）
                if buffer_data.len() >= 8192 {
                    eprintln!("[analyzer] 尝试初始化解码器...");
                    match crate::analyzer::decoder::StreamingDecoder::new(&buffer_data) {
                        Ok(d) => {
                            let sample_rate = d.sample_rate();
                            let channels = d.channels();
                            eprintln!("[analyzer] 解码器初始化成功: sample_rate={}, channels={}", sample_rate, channels);

                            // 设置音频参数
                            {
                                let mut buffer = SPECTRUM_BUFFER.lock().await;
                                buffer.set_audio_params(sample_rate, channels);
                            }

                            decoder = Some(d);
                            initialized = true;
                        }
                        Err(e) => {
                            eprintln!("[analyzer] 初始化解码器失败: {}", e);
                            return;
                        }
                    }
                }
            } else if let Some(ref mut d) = decoder {
                d.feed(&chunk);

                // 尝试解码所有可用的帧
                while let Some(result) = d.decode_frame() {
                    let mut buffer = SPECTRUM_BUFFER.lock().await;
                    buffer.push_pcm_frame(&result.pcm_data);
                    if buffer.len() % 100 == 0 {
                        eprintln!("[analyzer] 已处理 {} 帧", buffer.len());
                    }
                }
            }
        }

        eprintln!("[analyzer] 分析任务结束");
    });

    // 获取流式数据
    let stream = response.bytes_stream();

    // 创建流式响应，同时将数据发送给分析模块
    let stream = stream.map(move |chunk_result| {
        match chunk_result {
            Ok(chunk) => {
                // 发送数据到分析任务（非阻塞）
                let _ = tx.try_send(chunk.to_vec());
                Ok(chunk)
            }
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
    headers.insert("Accept-Ranges", "bytes".parse().unwrap());

    // 保留 Content-Length（如果存在）
    if let Some(len) = content_length {
        if let Ok(val) = len.parse() {
            headers.insert("Content-Length", val);
        }
    }

    (headers, Body::from_stream(stream)).into_response()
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
