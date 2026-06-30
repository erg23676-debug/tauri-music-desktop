import {
  DEFAULT_ACCENT,
  DEFAULT_MODE,
  THEME_STORAGE_KEY,
} from "@/config/theme";

/**
 * 防闪烁脚本：在首屏绘制前同步设置 <html> 的 .dark 类与 data-accent，
 * 避免刷新/启动时先按默认渲染再被 JS 改掉造成的闪烁（FOUC）。
 * 读取的是 zustand persist 写入的 { state: { mode, accent } } 结构，key 与 store 一致。
 */
export function ThemeScript() {
  const code = `(function(){try{
var d=document.documentElement;
var m=${JSON.stringify(DEFAULT_MODE)},a=${JSON.stringify(DEFAULT_ACCENT)};
try{var raw=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(raw){var s=JSON.parse(raw).state||{};if(s.mode)m=s.mode;if(s.accent)a=s.accent;}}catch(e){}
try{var dark=m==='dark'||(m==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);d.classList.toggle('dark',dark);}catch(e){d.classList.toggle('dark',m==='dark');}
d.dataset.accent=a;
}catch(e){console.warn('ThemeScript error:',e)}})();`;

  // 内联同步脚本，必须在 body 首位以尽早执行
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
