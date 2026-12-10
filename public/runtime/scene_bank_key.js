export function createSceneBankKeyCache() {
  let previousA, previousB, previousC, previousD, key;
  return (a, b, c, d) => {
    if (key !== undefined && a === previousA && b === previousB && c === previousC && d === previousD) return key;
    const banks = [a, b, c, d].filter(bank => bank >= 0);
    key = 'scene-bank|' + Array.from(new Set(banks)).sort((x, y) => x - y).join(',');
    previousA = a; previousB = b; previousC = c; previousD = d;
    return key;
  };
}
