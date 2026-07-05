/// 统一日志模块
///
/// 只打印：完整URL、请求参数、响应状态、完整响应内容

const SEPARATOR: &str = "────────────────────────────────────────";

/// 打印 API 请求日志
pub fn api_request(module: &str, method: &str, url: &str, params: &[(&str, &str)]) {
    println!();
    println!("[{}] {}", module, SEPARATOR);
    println!("[{}] {} {}", module, method, url);
    if !params.is_empty() {
        for (key, value) in params {
            println!("[{}]   {} = {}", module, key, value);
        }
    }
}

/// 打印 API 响应日志
pub fn api_response(module: &str, status: u16, _body: &str) {
    println!("[{}] 状态码: {}", module, status);
    println!("[{}] {}", module, SEPARATOR);
    println!();
}

/// 打印警告日志
pub fn warn(module: &str, message: &str) {
    println!("[{}] ⚠️ 警告: {}", module, message);
}
