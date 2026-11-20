import { spawn } from "node:child_process";

const TOPMOST_SCRIPT = `
$source = @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class LedDjPreviewTopmost {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);

  public static bool Pin(string token) {
    bool found = false;
    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      var title = new StringBuilder(1024);
      GetWindowText(hWnd, title, title.Capacity);
      if (title.ToString().IndexOf(token, StringComparison.Ordinal) < 0) return true;
      found = SetWindowPos(hWnd, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
      return false;
    }, IntPtr.Zero);
    return found;
  }
}
'@
Add-Type -TypeDefinition $source
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  if ([LedDjPreviewTopmost]::Pin($env:LED_DJ_PREVIEW_TOKEN)) { exit 0 }
  Start-Sleep -Milliseconds 100
}
exit 2
`;

const encodedScript = Buffer.from(TOPMOST_SCRIPT, "utf16le").toString("base64");

export function pinWindowsPreviewTopmost(titleToken, {
  platform = process.platform,
  spawnImpl = spawn,
  timeoutMs = 4500
} = {}) {
  if (platform !== "win32") return Promise.resolve({ ok: false, unsupported: true });
  return new Promise((resolve, reject) => {
    const child = spawnImpl("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy", "Bypass",
      "-EncodedCommand", encodedScript
    ], {
      env: { ...process.env, LED_DJ_PREVIEW_TOKEN: titleToken },
      stdio: "ignore",
      windowsHide: true
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("PREVIEW_TOPMOST_TIMEOUT"));
    }, timeoutMs);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, found: code === 0 });
    });
  });
}
