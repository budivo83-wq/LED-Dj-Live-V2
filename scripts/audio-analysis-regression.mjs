import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarizeAnalysisSamples } from './audio-analysis-benchmark.mjs';

function buildRegressionReport(cases) {
  const results = cases.map(({ name, payload }) => ({ name, ...summarizeAnalysisSamples(payload) }));
  const baseline = results[0];
  const comparisons = results.slice(1).map((result) => ({
    name: result.name,
    bpmDelta: result.bpm.median - baseline.bpm.median,
    confidenceDelta: result.confidence.mean - baseline.confidence.mean,
    eventF1Delta: result.eventQuality.totals.f1 - baseline.eventQuality.totals.f1,
    recallDelta: result.eventQuality.totals.recall - baseline.eventQuality.totals.recall,
    eventRateDelta: result.eventRateHz - baseline.eventRateHz,
  }));
  return { cases: results, baseline: baseline?.name || null, comparisons };
}

export { buildRegressionReport };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2];
  const outputPath = process.argv[3];
  if (!directory) {
    console.error('Usage: node scripts/audio-analysis-regression.mjs <export-directory> [report.json]');
    process.exitCode = 2;
  } else {
    const cases = fs.readdirSync(directory)
      .filter((name) => name.toLowerCase().endsWith('.json'))
      .sort()
      .map((name) => ({ name, payload: JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8')) }));
    const report = buildRegressionReport(cases);
    const serialized = JSON.stringify(report, null, 2);
    if (outputPath) fs.writeFileSync(outputPath, `${serialized}\n`);
    console.log(serialized);
  }
}
