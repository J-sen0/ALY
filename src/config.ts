// 游戏全局常量：画布尺寸、配色与中文字体栈
export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

export const COLORS = {
  background: '#101820',
  panel: 0x1b2733,
  panelStroke: 0x3d5166,
  accent: '#6fd6c4',
  text: '#e8eef4',
  subText: '#93a4b5',
} as const;

// 优先使用各平台自带中文字体，避免额外字体资源体积
export const FONT_FAMILY =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
