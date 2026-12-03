import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// main2 = Oreum(오름) 새 디자인 버전. 저장소 맨 위의 A11y Translator 앱(src)과 따로 도는 독립 앱입니다. 배포할 때는 그 앱의 화면을 /a11y-app/ 에 같이 넣어요 (scripts/build-a11y.mjs).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5183 },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
