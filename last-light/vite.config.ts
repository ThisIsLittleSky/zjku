import {defineConfig} from 'vite';
export default defineConfig({
  build: {
    rollupOptions: {
      input: {main: 'index.html', preview: 'preview.html', arsenal: 'arsenal.html'},
      output: {
        manualChunks: {
          three: ['three', 'three/addons/objects/Sky.js', 'three/addons/environments/RoomEnvironment.js'],
          physics: ['@dimforge/rapier3d-compat'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    // 探针把截图写进 artifacts/，模型源件在 models-src/；这些都不属于页面依赖，
    // 不排除就会触发整页热更新，把正在跑的 QA 会话（window.__game）打断。
    watch: {
      ignored: [
        '**/artifacts/**',
        '**/models-src/**',
        '**/dist/**',
        '**/*.png',
        '**/*.jpg',
        '**/*.log',
        '**/*.json.bak',
      ],
    },
  },
});
