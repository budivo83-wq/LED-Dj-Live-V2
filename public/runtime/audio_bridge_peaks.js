// Preserve short transients between bridge messages without holding them
// beyond the next message. Continuous bands still use their latest values.
export function createAudioBridgePeaks() {
  let beat = 0;
  let onset = 0;
  return {
    observe(signals, enabled) {
      if (!enabled) { beat = 0; onset = 0; return; }
      beat = Math.max(beat, Math.min(1, Number(signals.beatPulse ?? signals.kick ?? signals.pulse) || 0));
      onset = Math.max(onset, Math.min(1, Number(signals.onset) || 0));
    },
    consume() {
      const peaks = { beatPulse: beat, onset };
      beat = 0;
      onset = 0;
      return peaks;
    }
  };
}
