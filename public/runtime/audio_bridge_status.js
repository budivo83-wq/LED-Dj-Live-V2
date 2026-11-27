export const AUDIO_BRIDGE_TIMEOUT_MS = 750;

export function isAudioBridgeFresh(payload, now = Date.now()) {
  const at = Number(payload?.at);
  const age = now - at;
  return payload?.enabled === true && Number.isFinite(at) && at > 0
    && age >= 0 && age <= AUDIO_BRIDGE_TIMEOUT_MS;
}

export function getAudioBridgeStatus(payload, now = Date.now()) {
  if (!payload) return 'OFFLINE';
  if (payload.enabled !== true) return 'OFF';
  return isAudioBridgeFresh(payload, now) ? 'LIVE' : 'WAITING';
}
