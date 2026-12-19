import { defineConfig } from 'vite';

// Vite 构建配置：纯前端静态站点，无后端代理
export default defineConfig({
  // 使用相对路径，构建产物可直接部署到任意静态托管的根路径或子路径
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
    // Phaser 单包体积较大，放宽体积告警阈值（约 1.2MB gzip 前）
    chunkSizeWarningLimit: 1600,
  },
});
