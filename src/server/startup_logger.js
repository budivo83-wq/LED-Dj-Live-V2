export function startServerWithLogs(server, { port, host = "127.0.0.1", logger = console } = {}) {
  const url = `http://127.0.0.1:${port}/`;
  server.listen(port, host, () => {
    logger.log(url);
    // Browser launch is handled externally; avoid opening a second fullscreen window.
  });
}
