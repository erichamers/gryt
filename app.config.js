// Estende o app.json. A chave do Google Maps (Android) vem da variável de ambiente
// GOOGLE_MAPS_ANDROID_API_KEY, guardada no EAS (não fica no repositório).
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  if (!key) return config;
  return {
    ...config,
    android: {
      ...config.android,
      config: { ...(config.android?.config ?? {}), googleMaps: { apiKey: key } },
    },
  };
};
