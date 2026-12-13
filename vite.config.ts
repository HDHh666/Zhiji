import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  server: {fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.runtime/**','**/server/.local/**']}},
  build: { target: 'es2022' },
})
