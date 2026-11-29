function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function harmonicityFromFlatness(flatness, harmonicGain = 1.35) {
  return clamp01(1 - clamp01(flatness) * harmonicGain);
}

function percussiveActivity(flux, zeroCrossingRate, fluxWeight = 0.65) {
  const weightedFlux = clamp01(flux) * clamp01(fluxWeight);
  const weightedNoise = clamp01(zeroCrossingRate * 7) * (1 - clamp01(fluxWeight));
  return clamp01(weightedFlux + weightedNoise);
}

function vocalPresence(midEnergy, harmonicity, flux, midGain = 2.2, fluxSuppression = 1.4) {
  return clamp01(midEnergy * midGain) * clamp01(harmonicity) * (1 - clamp01(flux * fluxSuppression));
}

export { harmonicityFromFlatness, percussiveActivity, vocalPresence };
