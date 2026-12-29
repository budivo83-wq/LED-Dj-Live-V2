// Keep the animation clock independent from the speed parameter. Speed belongs
// to the shader parameters; rewriting time here made every time-based part of
// an effect jump when only speed changed.
export function createPhasePreservingTime() {
  return function phasePreservingTime(owner, rawTime) {
    void owner;
    return rawTime;
  };
}
