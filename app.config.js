// Estende o app.json.
// - A chave do Google Maps (Android) vem da variável de ambiente GOOGLE_MAPS_ANDROID_API_KEY, guardada no EAS.
// - Health Connect (Android) só entra com HEALTH_CONNECT=1 (ambientes development/preview do EAS). Sem ela o build
//   sai sem as permissões de saúde e sem o card, para a Play não exigir a declaração de apps de saúde.
//   Publicar OTA com --environment do canal, para o extra.healthConnect bater com o build.
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  const healthConnect = process.env.HEALTH_CONNECT === '1';
  let out = { ...config, extra: { ...(config.extra ?? {}), healthConnect } };
  if (key) {
    out.android = { ...out.android, config: { ...(out.android?.config ?? {}), googleMaps: { apiKey: key } } };
  }
  if (!healthConnect) {
    out.android = {
      ...out.android,
      permissions: (out.android?.permissions ?? []).filter((p) => !p.startsWith('android.permission.health.')),
    };
    out.plugins = (out.plugins ?? []).filter((p) => (Array.isArray(p) ? p[0] : p) !== 'react-native-health-connect');
  }
  return out;
};
