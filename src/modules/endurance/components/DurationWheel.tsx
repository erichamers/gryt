import { WheelColumn, WheelPanel } from '../../../core/components/WheelPanel';

type Props = { visible: boolean; seconds: number; onChange: (seconds: number) => void; onClose: () => void };

const HOURS = Array.from({ length: 6 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const SECONDS = Array.from({ length: 12 }, (_, i) => i * 5);

// Duração da etapa nas rodinhas nativas: horas, minutos e segundos de 5 em 5.
export default function DurationWheel({ visible, seconds, onChange, onClose }: Props) {
  const total = Math.round(seconds / 5) * 5;
  const h = Math.min(5, Math.floor(total / 3600));
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const set = (nh: number, nm: number, ns: number) => onChange(nh * 3600 + nm * 60 + ns);

  return (
    <WheelPanel visible={visible} onClose={onClose}>
      <WheelColumn value={h} values={HOURS} unit="h" onChange={(v) => set(v, m, s)} />
      <WheelColumn value={m} values={MINUTES} unit="min" onChange={(v) => set(h, v, s)} />
      <WheelColumn value={s} values={SECONDS} unit="s" format={(v) => String(v).padStart(2, '0')} onChange={(v) => set(h, m, v)} />
    </WheelPanel>
  );
}
