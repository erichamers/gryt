// Só em desenvolvimento: grava no Saúde do simulador uma corrida falsa (trajeto, FC, distância),
// para testar a leitura sem Apple Watch. Nunca roda em build de loja (__DEV__).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function seedFakeRun(mod: any): Promise<void> {
  const existing = await mod.queryWorkoutSamples({ limit: 1, filter: { workoutActivityType: 37 } });
  if (existing.length) return;
  const start = new Date();
  start.setDate(start.getDate() - 1);
  start.setHours(6, 41, 0, 0);
  const durationS = 26 * 60 + 52;
  const end = new Date(start.getTime() + durationS * 1000);
  const totalM = 5210;
  // Volta em torno da Lagoa (Rio), ~5,2 km.
  const center = { lat: -22.9737, lon: -43.2124 };
  const rLat = 0.0072;
  const rLon = 0.0078;
  const locations = [];
  const distance = [];
  const hr = [];
  for (let t = 0; t <= durationS; t += 2) {
    const a = (t / durationS) * 2 * Math.PI;
    locations.push({
      latitude: center.lat + rLat * Math.sin(a),
      longitude: center.lon + rLon * Math.cos(a) * (1 + 0.15 * Math.sin(3 * a)),
      altitude: 4 + 6 * Math.sin(2 * a) + (t % 10) / 10,
      course: 0,
      speed: totalM / durationS,
      horizontalAccuracy: 5,
      verticalAccuracy: 3,
      date: new Date(start.getTime() + t * 1000),
    });
  }
  for (let t = 0; t < durationS; t += 10) {
    const pace = 1 + 0.08 * Math.sin(t / 200);
    distance.push({
      quantityType: 'HKQuantityTypeIdentifierDistanceWalkingRunning',
      unit: 'm',
      quantity: ((totalM / durationS) * 10) / pace,
      startDate: new Date(start.getTime() + t * 1000),
      endDate: new Date(start.getTime() + Math.min(durationS, t + 10) * 1000),
    });
  }
  for (let t = 0; t < durationS; t += 5) {
    const d = new Date(start.getTime() + t * 1000);
    hr.push({
      quantityType: 'HKQuantityTypeIdentifierHeartRate',
      unit: 'count/min',
      quantity: Math.round(128 + 26 * Math.min(1, t / 400) + 4 * Math.sin(t / 90)),
      startDate: d,
      endDate: d,
    });
  }
  const sum = distance.reduce((s, d) => s + d.quantity, 0);
  const workout = await mod.saveWorkoutSample(37, [...distance, ...hr], start, end, { distance: sum, energyBurned: 410 });
  await workout.saveWorkoutRoute(locations);
}
