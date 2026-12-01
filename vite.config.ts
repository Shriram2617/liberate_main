import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
// tesseract.js must be pre-bundled (CJS interop); pdfjs-dist is excluded so
// its worker resolves from the package itself.
  optimizeDeps: {
    exclude: ['lucide-react', 'pdfjs-dist'],
  },
});
