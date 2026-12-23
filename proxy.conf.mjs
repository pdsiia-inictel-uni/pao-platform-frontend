// Dev proxy: single origin, like Nginx.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env: defaults.
}

const env = process.env;

export default {
  '/api': {
    target: env.GEOPORTAL_API_TARGET ?? 'http://localhost:8000',
    secure: false,
    changeOrigin: true,
  },
};
