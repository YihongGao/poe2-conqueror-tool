// Dev tool: prints what the recognizer reads for the given fixture numbers (npm run recognize -- 1 2 3).
import { recognizeArmy } from '../src/core/recognize';
import { loadTemplates, screenshot } from './fixtureIo';

const templates = loadTemplates();
for (const n of process.argv.slice(2)) {
  const rec = recognizeArmy(screenshot(+n), templates);
  console.log(`army-${n}`, JSON.stringify(rec.panel));
  rec.army.forEach((s, i) => {
    const r = rec.slots[i];
    console.log(` ${i} ${s?.troopId} x${s?.count} conf ${r?.confidence.toFixed(2)} digits ${r?.digits.score.toFixed(2)}/${r?.digits.margin.toFixed(2)} score ${r?.score.toFixed(3)} | ${r?.runnerUp?.troopId} ${r?.runnerUp?.score.toFixed(3)}`);
  });
}
