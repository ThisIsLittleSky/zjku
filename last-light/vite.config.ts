import {defineConfig} from 'vite';
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three', 'three/addons/objects/Sky.js', 'three/addons/environments/RoomEnvironment.js'],
          physics: ['@dimforge/rapier3d-compat'],
        },
      },
    },
  },
  server: { port: 5173, strictPort: true },
});
