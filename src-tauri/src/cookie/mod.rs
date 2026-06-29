use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

/// 获取 Cookie 文件的存储路径
///
/// 路径规则：
/// - macOS:   ~/Library/Application Support/com.taurimusic.app/{provider}.cookie
/// - Windows: C:\Users\{user}\AppData\Roaming\com.taurimusic.app\{provider}.cookie
/// - Linux:   ~/.local/share/com.taurimusic.app/{provider}.cookie
fn get_cookie_path(provider: &str) -> Result<PathBuf, String> {
    let data_dir = dirs::data_dir().ok_or_else(|| "[cookie] failed to get data directory".to_string())?;

    let app_dir = data_dir.join("com.taurimusic.app");

    if !app_dir.exists() {
        fs::create_dir_all(&app_dir)
            .map_err(|e| format!("[cookie] failed to create data directory: {}", e))?;
    }

    let filename = format!("{}.cookie", provider);
    Ok(app_dir.join(filename))
}

/// QQ Cookie 特殊处理
///
/// - `login_type === 2`（微信登录）时：`wxuin` → `uin`
/// - `qqmusic_uin` / `p_uin` → `uin`
/// - `uin` 值标准化（去除前导零等）
pub fn normalize_qq_cookie(cookie_str: &str) -> String {
    let mut map = HashMap::new();

    for segment in cookie_str.split(';') {
        let trimmed = segment.trim();
        if let Some((key, value)) = trimmed.split_once('=') {
            map.insert(key.trim().to_string(), value.trim().to_string());
        }
    }

    if let Some(wxuin) = map.get("wxuin") {
        if !map.contains_key("uin") {
            map.insert("uin".to_string(), wxuin.clone());
        }
    }

    if let Some(qqmusic_uin) = map.get("qqmusic_uin") {
        if !map.contains_key("uin") {
            map.insert("uin".to_string(), qqmusic_uin.clone());
        }
    }
    if let Some(p_uin) = map.get("p_uin") {
        if !map.contains_key("uin") {
            map.insert("uin".to_string(), p_uin.clone());
        }
    }

    if let Some(uin) = map.get("uin") {
        let normalized = uin.trim_start_matches('0');
        if normalized.is_empty() {
            map.insert("uin".to_string(), "0".to_string());
        } else {
            map.insert("uin".to_string(), normalized.to_string());
        }
    }

    map.remove("wxuin");
    map.remove("qqmusic_uin");
    map.remove("p_uin");

    let mut pairs: Vec<_> = map.iter().collect();
    pairs.sort_by_key(|(k, _)| k.to_string());

    pairs
        .iter()
        .map(|(k, v)| format!("{}={}", k, v))
        .collect::<Vec<_>>()
        .join("; ")
}

/// 保存 Cookie 到文件
pub fn save_cookie(provider: &str, cookie_text: &str) -> Result<(), String> {
    let path = get_cookie_path(provider)?;

    let processed_cookie = if provider == "qq" {
        normalize_qq_cookie(cookie_text)
    } else {
        cookie_text.to_string()
    };

    fs::write(&path, &processed_cookie)
        .map_err(|e| format!("[cookie] failed to write cookie file: {}", e))?;

    Ok(())
}

/// 从文件读取 Cookie
pub fn get_cookie(provider: &str) -> Result<String, String> {
    let path = get_cookie_path(provider)?;

    if !path.exists() {
        return Ok(String::new());
    }

    let content = fs::read_to_string(&path)
        .map_err(|e| format!("[cookie] failed to read cookie file: {}", e))?;

    Ok(content)
}

/// 删除 Cookie 文件
pub fn delete_cookie(provider: &str) -> Result<(), String> {
    let path = get_cookie_path(provider)?;

    if path.exists() {
        fs::remove_file(&path)
            .map_err(|e| format!("[cookie] failed to delete cookie file: {}", e))?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_qq_cookie() {
        let input = "wxuin=12345; qqmusic_key=abc; Path=/";
        let result = normalize_qq_cookie(input);
        assert!(result.contains("uin=12345"));
        assert!(result.contains("qqmusic_key=abc"));
        assert!(!result.contains("wxuin"));
    }

    #[test]
    fn test_normalize_qq_cookie_leading_zeros() {
        let input = "uin=00012345";
        let result = normalize_qq_cookie(input);
        assert!(result.contains("uin=12345"));
    }
}
