function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function classifySection({ recentEnergy, previousEnergy, motion, novelty, kick }) {
  const recent = clamp01(recentEnergy);
  const rise = Number(recentEnergy) - Number(previousEnergy);
  if (recent < 0.14) return 'BREAK';
  if (rise > 0.18 && kick > 0.48 && novelty > 0.2) return 'DROP';
  if (rise > 0.12 && (motion > 0.24 || novelty > 0.24)) return 'BUILD';
  return 'GROOVE';
}

function updateSectionCandidate(current, candidate, count, required = 6, previousCandidate = candidate) {
  const nextCount = previousCandidate === candidate ? count + 1 : 1;
  return {
    section: nextCount >= required ? candidate : current,
    candidate,
    count: nextCount,
    confidence: clamp01(nextCount / required),
    confirmed: nextCount >= required,
  };
}

function structureConfidence(energy, novelty, motion, tempoConfidence = 0) {
  return clamp01(clamp01(energy) * 0.35 + clamp01(novelty) * 0.25 + clamp01(motion) * 0.2 + clamp01(tempoConfidence) * 0.2);
}

export { classifySection, updateSectionCandidate, structureConfidence };
