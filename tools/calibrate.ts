// npm run calibrate: portrait match statistics over the fixtures (best score of correct troops vs the best wrong one).
import fs from 'node:fs';
import { recognizeArmy } from '../src/core/recognize';
import { loadTemplates, screenshot } from './fixtureIo';

const templates = loadTemplates();
let minCorrect = 1, maxWrong = -1, minMargin = 1, wrong = 0, n = 0, minConf = 1;
for (let f = 1; f <= 9; f++) {
  const truth = JSON.parse(fs.readFileSync(`fixtures/screenshots/army-0${f}.json`, 'utf8')) as { army: { troopId: string }[] };
  const rec = recognizeArmy(screenshot(f), templates);
  rec.slots.forEach((s, i) => {
    if (!s) return;
    n++;
    minConf = Math.min(minConf, s.confidence);
    if (rec.army[i]!.troopId === truth.army[i]!.troopId) {
      minCorrect = Math.min(minCorrect, s.score);
      minMargin = Math.min(minMargin, s.score - (s.runnerUp?.score ?? 0));
      maxWrong = Math.max(maxWrong, s.runnerUp?.score ?? -1);
    } else wrong++;
  });
}
console.log(`${n} slots, ${wrong} wrong troops; lowest correct score ${minCorrect.toFixed(3)}, highest runner-up ${maxWrong.toFixed(3)}, smallest margin ${minMargin.toFixed(3)}, lowest confidence ${minConf.toFixed(2)}`);
