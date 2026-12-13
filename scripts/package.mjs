import { copyFile, mkdir } from 'node:fs/promises'
await mkdir('output', { recursive: true })
await copyFile('dist/index.html', 'output/枝记.html')
