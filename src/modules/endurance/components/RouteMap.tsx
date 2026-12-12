import { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polygon, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Updates from 'expo-updates';
import { colors, isLight } from '../../../core/theme';
import RouteTrace from './RouteTrace';
import { GOOGLE_DARK_STYLE } from './googleDarkStyle';
import { themedStyles } from '../../../core/theme/themedStyles';

// Builds Android a partir desta versão nativa levam a chave do Google Maps. Antes dela o mapa
// fecharia o app, então mostra só o desenho do trajeto.
const ANDROID_MAPS_RUNTIME = '1.5.0';

function androidHasMaps() {
  const rt = Updates.runtimeVersion;
  if (!rt) return __DEV__;
  const a = rt.split('.').map(Number);
  const b = ANDROID_MAPS_RUNTIME.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i];
  return true;
}

const isAndroid = Platform.OS === 'android';

// Trajeto sobre o mapa escuro: Apple Maps no iOS, Google Maps com estilo escuro no Android.
export default function RouteMap({ route }: { route: [number, number][] }) {
  const ref = useRef<MapView>(null);
  const [width, setWidth] = useState(0);
  if (route.length < 2) return null;
  if (Platform.OS !== 'ios' && !(isAndroid && androidHasMaps())) return <RouteTrace route={route} height={220} />;

  const coords = route.map(([latitude, longitude]) => ({ latitude, longitude }));
  const lats = route.map((p) => p[0]);
  const lons = route.map((p) => p[1]);
  // Altura acompanha o formato do trajeto (largo = mais baixo, comprido = mais alto).
  const midLat = ((Math.min(...lats) + Math.max(...lats)) / 2) * (Math.PI / 180);
  const spanX = (Math.max(...lons) - Math.min(...lons)) * Math.cos(midLat) || 1e-6;
  const spanY = Math.max(...lats) - Math.min(...lats) || 1e-6;
  const height = width ? Math.round(Math.min(320, Math.max(180, (width - 2 * PAD) * (spanY / spanX) + 2 * PAD))) : 240;

  const initialRegion = {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lons) + Math.max(...lons)) / 2,
    latitudeDelta: (Math.max(...lats) - Math.min(...lats)) * 1.4 || 0.01,
    longitudeDelta: (Math.max(...lons) - Math.min(...lons)) * 1.4 || 0.01,
  };

  return (
    <View style={[styles.box, { height }]} pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        provider={isAndroid ? PROVIDER_GOOGLE : undefined}
        customMapStyle={isAndroid && !isLight() ? GOOGLE_DARK_STYLE : undefined}
        userInterfaceStyle={isLight() ? 'light' : 'dark'}
        mapType={isAndroid ? 'standard' : 'mutedStandard'}
        showsPointsOfInterest={false}
        showsBuildings={false}
        showsCompass={false}
        toolbarEnabled={false}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        key={height}
        onMapReady={() =>
          ref.current?.fitToCoordinates(coords, {
            edgePadding: { top: PAD, right: PAD, bottom: PAD + 12, left: PAD + 12 },
            animated: false,
          })
        }
      >
        {/* Véu preto por baixo da linha: puxa o mapa para o preto/cinza da marca. */}
        {!isAndroid && !isLight() && <Polygon coordinates={veil(initialRegion)} fillColor="rgba(0,0,0,0.42)" strokeWidth={0} />}
        {/* No claro a linha neon ganha um contorno preto por baixo, para aparecer no mapa claro. */}
        {isLight() && <Polyline coordinates={coords} strokeColor={colors.text} strokeWidth={7} lineJoin="round" lineCap="round" />}
        <Polyline coordinates={coords} strokeColor={colors.primary} strokeWidth={4} lineJoin="round" lineCap="round" />
        <Marker coordinate={coords[coords.length - 1]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <View style={[styles.dot, styles.end]} />
        </Marker>
        <Marker coordinate={coords[0]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <View style={[styles.dot, styles.start]} />
        </Marker>
      </MapView>
    </View>
  );
}

const PAD = 32;

/** Retângulo bem maior que a área visível, para o véu cobrir o mapa todo. */
function veil(r: { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number }) {
  const dLat = Math.max(r.latitudeDelta * 10, 1);
  const dLon = Math.max(r.longitudeDelta * 10, 1);
  return [
    { latitude: r.latitude - dLat, longitude: r.longitude - dLon },
    { latitude: r.latitude - dLat, longitude: r.longitude + dLon },
    { latitude: r.latitude + dLat, longitude: r.longitude + dLon },
    { latitude: r.latitude + dLat, longitude: r.longitude - dLon },
  ];
}

const styles = themedStyles(() => ({
  box: { borderRadius: 12, overflow: 'hidden', marginBottom: 20, backgroundColor: colors.surface },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.primaryBorder },
  start: { backgroundColor: colors.primary },
  end: { backgroundColor: colors.background },
}));
