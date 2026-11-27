export function createAudioBridgeCommands({ send, notify, now = Date.now, makeId = () => crypto.randomUUID() }) {
  let pending = null;
  const finish = (message, ok = false) => {
    const { command, preset } = pending;
    pending = null;
    notify({ pending: false, message, command, preset, ok });
  };
  return {
    request(command, preset) {
      if (pending) return false;
      pending = { requestId: makeId(), command, preset, deadline: now() + 2500 };
      notify({ pending: true, message: 'Čekám na potvrzení audio analýzy…' });
      try {
        send({ type: 'audio-analysis-command', command, preset, requestId: pending.requestId });
      } catch {
        finish('Propojení není dostupné. Otevřete Audio Analysis.');
        return false;
      }
      return true;
    },
    receive(payload) {
      if (!pending || payload?.type !== 'audio-analysis-command-result' || payload.requestId !== pending.requestId) return;
      const command = pending.command;
      finish(payload.ok === true
        ? command === 'enable' ? 'Propojení zapnuto. Stav LIVE potvrzuje příjem dat.'
          : command === 'disable' ? 'Propojení vypnuto. Audio analýza běží dál.' : 'Mapování potvrzeno audio analýzou.'
        : 'Audio analýza požadavek odmítla. Zkontrolujte její nastavení.', payload.ok === true);
    },
    tick() {
      if (pending && now() >= pending.deadline) finish('Audio analýza neodpověděla. Otevřete ji a požadavek zopakujte.');
    },
  };
}
