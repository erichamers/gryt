import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { RunEvent, RunState } from '../domain/run';
import { phraseFor, startPhrase } from '../domain/runText';

// Voz, bipes e vibração do treino pelo celular. A voz abaixa a música enquanto fala (sessão de áudio do sistema).

let beep: AudioPlayer | null = null;
let beepGo: AudioPlayer | null = null;
let ready = false;

function setup() {
  if (ready) return;
  ready = true;
  setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'mixWithOthers',
    allowsRecording: false,
    shouldRouteThroughEarpiece: false,
  }).catch(() => {});
  try {
    beep = createAudioPlayer(require('../../../../assets/sounds/beep.wav'));
    beepGo = createAudioPlayer(require('../../../../assets/sounds/beep-go.wav'));
  } catch {
    beep = beepGo = null;
  }
}

function play(p: AudioPlayer | null) {
  if (!p) return;
  try {
    p.seekTo(0);
    p.play();
  } catch {
    // sem som
  }
}

function say(text: string) {
  // useApplicationAudioSession false: o iOS cria a sessão da fala e abaixa a música só durante a frase.
  Speech.speak(text, { language: 'pt-BR', rate: 1.0, useApplicationAudioSession: false });
}

export function announceStart(s: RunState) {
  setup();
  play(beepGo);
  if (s.voice) {
    const t = startPhrase(s);
    if (t) say(t);
  }
}

export function announce(s: RunState, e: RunEvent) {
  setup();
  if (e.type === 'beep') {
    play(beep);
    return;
  }
  if (e.type === 'step' || e.type === 'finish') {
    play(beepGo);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }
  if (e.type === 'off') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  if (!s.voice) return;
  const t = phraseFor(s, e);
  if (t) say(t);
}

export function stopVoice() {
  Speech.stop().catch(() => {});
}
