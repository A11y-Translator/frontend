// 오름을 빌드할 때 웹 접근성 검사 화면(저장소 맨 위의 A11y Translator 앱)도 같이 빌드해서 dist/a11y-app/ 에 넣어요.
// 그러면 배포된 오름 한 곳에서 "웹 접근성 검사 → 결과 · 이슈 · 전달"이 다 돼요 (따로 배포할 필요 없음).
//  - 오름의 웹 접근성 화면(src/pages/a11y/A11yPage.tsx)이 배포 버전에서는 <오름 주소>/a11y-app/ 을 끼워 넣어요.
//  - 실제 검사는 오름의 서버 함수 api/scan.ts (/api/scan) 가 해요.
// npm run build 의 마지막에 불려요. 맨 위 폴더에 node_modules 가 없으면(Vercel) 먼저 설치해요.
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const main2 = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = join(main2, '..')
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' })

if (!existsSync(join(root, 'node_modules', 'vite'))) run('npm ci --include=dev --no-audit --no-fund')
run(`npx vite build --base /a11y-app/ --outDir "${join(main2, 'dist', 'a11y-app')}" --emptyOutDir`)
