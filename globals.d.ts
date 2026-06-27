// 为全局 CSS 的副作用导入（如 `import "./globals.css"`）提供模块声明，
// 消除 TS2882。Next 自带类型只声明了 *.module.css，未声明普通 *.css。
declare module "*.css";
