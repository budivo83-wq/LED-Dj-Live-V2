export const STARTUP_STALL_GAP_MS = 900;
export const STARTUP_READY_MIN_FRAMES = 90;
export const STARTUP_READY_STABLE_MS = 1800;
export const STARTUP_READY_MIN_WARMUP_MS = 1200;
export const STARTUP_PROGRESS_STABLE_MS = 1800;
export const STARTUP_PROGRESS_AFTER_READY_MS = 2400;
export const STARTUP_GUARD_FAILSAFE_MS = 12000;

export const MANUAL_PALETTE_COLOR_SLOTS = 9;

export const STATE_SYNC_MESSAGE_TYPE = "led-state-sync";
export const ANIMATION_LIBRARY_SYNC_KEY = "led-animation-library-sync-v1";
export const OUTPUT_MODE_BLX_NET = "blx_net";
export const OUTPUT_MODE_BLX_SERIAL = "blx_serial";

export const GPU_PREWARM_START_DELAY_MS = 900;
export const GPU_PREWARM_DEFAULT_CHUNK_SIZE = 12;
// Let the browser repaint the loading overlay between synchronous WebGL
// driver compilations. GPU-only runtime is preserved; this only changes the
// pacing of startup compilation.
export const GPU_PREWARM_DEFAULT_YIELD_MS = 16;
export const GPU_PREWARM_INTERACTIVE_CHUNK_SIZE = 1;
export const GPU_PREWARM_INTERACTIVE_YIELD_MS = 16;
