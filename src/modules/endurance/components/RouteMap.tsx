import { useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { colors } from '../../../core/theme';
import RouteTrace from './RouteTrace';

// Trajeto sobre o mapa (Apple Maps escuro no iOS). No Android ainda não há chave do Google Maps:
// mostra só o desenho do trajeto.
export default function RouteMap({ route, height = 240 }: { route: [number, number][]; height?: number }) {
  const ref = useRef<MapView>(null);
  if (route.length < 2) return null;
  if (Platform.OS !== 'ios') return <RouteTrace route={route} height={height} />;

  const coords = route.map(([latitude, longitude]) => ({ latitude, longitude }));
  const lats = route.map((p) => p[0]);
  const lons = route.map((p) => p[1]);
  const initialRegion = {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lons) + Math.max(...lons)) / 2,
    latitudeDelta: (Math.max(...lats) - Math.min(...lats)) * 1.4 || 0.01,
    longitudeDelta: (Math.max(...lons) - Math.min(...lons)) * 1.4 || 0.01,
  };

  return (
    <View style={[styles.box, { height }]} pointerEvents="none">
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        userInterfaceStyle="dark"
        mapType="mutedStandard"
        showsPointsOfInterest={false}
        showsBuildings={false}
        showsCompass={false}
        toolbarEnabled={false}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        onMapReady={() =>
          ref.current?.fitToCoordinates(coords, {
            edgePadding: { top: 28, right: 28, bottom: 28, left: 28 },
            animated: false,
          })
        }
      >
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

const styles = StyleSheet.create({
  box: { borderRadius: 12, overflow: 'hidden', marginBottom: 20, backgroundColor: colors.surface },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.primary },
  start: { backgroundColor: colors.primary },
  end: { backgroundColor: colors.background },
});
