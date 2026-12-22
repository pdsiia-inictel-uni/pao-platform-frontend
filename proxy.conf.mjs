// Dev server proxy: same single-origin topology as Nginx in production.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env: use the defaults below.
}

const env = process.env;

export default {
  '/api': {
    target: env.GEOPORTAL_API_TARGET ?? 'http://localhost:8000',
    secure: false,
    changeOrigin: true,
  },
  '/geoserver': {
    target: env.GEOPORTAL_GEOSERVER_TARGET ?? 'http://localhost:8080',
    secure: false,
    changeOrigin: true,
  },
};
