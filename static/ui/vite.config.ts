import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Forge serves the bundle from a sub-path, so assets must be relative.
export default defineConfig({ plugins: [react()], base: './' });
