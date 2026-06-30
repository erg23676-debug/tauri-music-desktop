// player 功能模块内的类型定义。
// 只属于本功能的类型放这里；跨多个功能共享的类型才提升到全局 types/。

export interface Track {
  id: string;
  title: string;
  artist: string;
  /** 音频地址（本地文件路径或远程 URL） */
  url: string;
  /** 时长（秒），可选 */
  duration?: number;
  cover?: string;
  /** 平台标识：qq | netease */
  provider?: string;
  /** 平台内的歌曲 ID */
  platformId?: string;
}
