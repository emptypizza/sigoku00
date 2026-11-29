// Measure the hall's final sound mix without using a microphone or speakers.
import assert from 'node:assert/strict';
import { walkToZ } from './courtyard-walk.mjs';
import { writeFile } from 'node:fs/promises';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.argv[2] || 'http://127.0.0.1:4181/sigoku00/';

const report = {
  url,
  testedAt: new Date().toISOString(),
  measurement: 'Peak absolute deviation from 128 in 8-bit time-domain output of the hall final mix',
  browsers: [],
};

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 750 }, locale: 'ko-KR' });
    await page.addInitScript(() => {
      const mix = new Map();
      const connect = GainNode.prototype.connect;
      GainNode.prototype.connect = function (to, ...args) {
        if (to instanceof AudioDestinationNode) {
          const meter = this.context.createAnalyser();
          connect.call(this, meter);
          mix.set(this.context, meter);
        }
        return connect.call(this, to, ...args);
      };
      const sound = (window.practiceSound = { peaks: {}, strikes: 0, bowls: 0 });
      const start = AudioBufferSourceNode.prototype.start;
      let meter, segment;
      AudioBufferSourceNode.prototype.start = function (...args) {
        const duration = this.buffer?.duration;
        if (Math.abs(duration - 2.4) < 0.04) segment = 'lead';
        else if (Math.abs(duration - 0.55) < 0.12) {
          segment = 'response';
          sound.strikes++;
        } else if (duration > 100 && this.loop) segment = 'listening';
        else return start.call(this, ...args);
        meter = mix.get(this.context);
        return start.call(this, ...args);
      };
      const startTone = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        const cue = { 392: 'pulse', 880: 'correct', 220: 'miss', 494: 'cadence', 384: 'bowl' }[this.frequency.value];
        if (cue) {
          if (cue === 'bowl') sound.bowls++;
          segment = cue;
          meter = mix.get(this.context);
        }
        return startTone.call(this, ...args);
      };
      const samples = new Uint8Array(2048);
      setInterval(() => {
        if (!meter) return;
        meter.getByteTimeDomainData(samples);
        let peak = 0;
        for (const value of samples) peak = Math.max(peak, Math.abs(value - 128));
        sound.now = peak;
        sound.peaks[segment] = Math.max(sound.peaks[segment] || 0, peak);
      }, 20);
    });
    await page.goto(url);
    await page.locator('#boot').waitFor({ state: 'hidden' });
    await walkToZ(page,36);
    await page.locator('[data-practice=chant]').click();
    await page.locator('#practice-next').click();
    await page.waitForFunction(() => window.islandSnapshot().practice.count === 1, null, {
      timeout: 30000,
    });
    const phrase = await page.evaluate(() => window.practiceSound);
    assert.ok(phrase.peaks.lead > 2, 'recorded lead reaches the final audio output');
    assert.ok(phrase.peaks.response > 2, 'recorded wood-block reaches the final audio output');
    assert.equal(phrase.strikes, 6);

    await page.locator('#chant-listen').click();
    await page.waitForFunction(() => window.practiceSound.peaks.listening > 0);
    await page.locator('#sound').click();
    await page.waitForTimeout(400);
    const mutedPeak = await page.evaluate(() => window.practiceSound.now);
    assert.equal(mutedPeak, 0, 'mute silences the recording');
    await page.locator('#sound').click();
    await page.waitForFunction(() => window.practiceSound.now > 0);
    await page.locator('#practice-stop').click();
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => window.practiceSound);
    assert.equal(after.now, 0, 'leaving stops the recording');

    await page.locator('[data-practice=meditate]').click();
    await page.locator('#med-rhythm').click();
    const roundsStarted = await page.evaluate(() => window.practiceSound.bowls);
    const keys = ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'];
    for (let cycle = 0; cycle < 3; cycle++) {
      for (let beat = 0; beat < 4; beat++) {
        // Let one note pass silently so the miss cue can also be measured.
        if (cycle === 0 && beat === 1) continue;
        await page.waitForFunction(({ beat, cycle }) => {
          const s = window.islandSnapshot().meditation;
          return s?.stage === 'play' && s.beat === beat && s.cycles === cycle && Math.abs(s.untilBeat) < 0.15;
        }, { beat, cycle });
        await page.keyboard.press(keys[beat]);
      }
    }
    await page.waitForFunction(() => window.islandSnapshot().meditation?.stage === 'rest');
    await page.waitForFunction(() => window.practiceSound.peaks.bowl > 2);
    const meditation = await page.evaluate(() => window.practiceSound);
    for (const cue of ['pulse', 'correct', 'miss', 'cadence', 'bowl'])
      assert.ok(meditation.peaks[cue] > 2, cue + ' reaches the final mix');
    assert.equal(meditation.bowls - roundsStarted, 1, 'one bowl at hall completion');
    await page.locator('#med-stand').click();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.practiceSound.now), 0);
    const observation = {
      engine: engine.name(),
      version: browser.version(),
      leadPeak: phrase.peaks.lead,
      responsePeak: phrase.peaks.response,
      moktakStrikes: phrase.strikes,
      fullRecordingPeak: after.peaks.listening,
      mutedPeak,
      resumedAfterUnmute: true,
      exitPeak: after.now,
      meditationPeaks: Object.fromEntries(
        ['pulse', 'correct', 'miss', 'cadence', 'bowl'].map(cue => [cue, meditation.peaks[cue]]),
      ),
      bowlsAtMeditationCompletion: meditation.bowls - roundsStarted,
    };
    report.browsers.push(observation);
    console.log(observation);
  } finally {
    await browser.close();
  }
}

if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify(report, null, 2) + '\n');
