import { WheelColumn, WheelPanel } from '../../../core/components/WheelPanel';

const MINUTES = Array.from({ length: 11 }, (_, i) => i);
const SECONDS = Array.from({ length: 12 }, (_, i) => i * 5);

// Descanso entre séries nas rodinhas nativas: minutos e segundos de 5 em 5.
export default function RestWheel(p: {
  visible: boolean;
  seconds: number;
  onChange: (s: number) => void;
  onClose: () => void;
}) {
  const m = Math.min(10, Math.floor(p.seconds / 60));
  const s = Math.round((p.seconds % 60) / 5) * 5;
  return (
    <WheelPanel visible={p.visible} onClose={p.onClose}>
      <WheelColumn value={m} values={MINUTES} unit="min" onChange={(v) => p.onChange(v * 60 + s)} />
      <WheelColumn
        value={s}
        values={SECONDS}
        unit="s"
        format={(v) => String(v).padStart(2, '0')}
        onChange={(v) => p.onChange(m * 60 + v)}
      />
    </WheelPanel>
  );
}
