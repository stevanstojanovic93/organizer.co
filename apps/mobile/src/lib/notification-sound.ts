import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

export function useNotificationSound() {
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.AudioContext) return;

    // Browsers require a user gesture before a page can play audio.
    const unlock = () => {
      audio.current ??= new AudioContext();
      if (audio.current.state !== 'running') void audio.current.resume().catch(() => {});
    };

    window.addEventListener('pointerup', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerup', unlock);
      window.removeEventListener('keydown', unlock);
      void audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, []);

  return useCallback(() => {
    const context = audio.current;
    if (context?.state !== 'running' || document.visibilityState !== 'visible' || !document.hasFocus()) return;

    const start = context.currentTime;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.setValueAtTime(660, start);
    tone.frequency.setValueAtTime(880, start + 0.09);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.12, start + 0.02);
    volume.gain.linearRampToValueAtTime(0, start + 0.21);
    tone.connect(volume);
    volume.connect(context.destination);
    tone.onended = () => {
      tone.disconnect();
      volume.disconnect();
    };
    tone.start(start);
    tone.stop(start + 0.21);
  }, []);
}
