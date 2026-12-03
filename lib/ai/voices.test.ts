import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanVoiceTune, defaultVoiceTune, probotVoice, tunedVoice } from './voices';

test('a tuning from a request is kept inside the limits, or refused', () => {
  assert.deepEqual(cleanVoiceTune({ speed: 9, pitch: 0.1, robot: -2 }), { speed: 1.3, pitch: 0.85, robot: 0 });
  assert.equal(cleanVoiceTune({ speed: 'fast', pitch: 1, robot: 0 }), null);
  assert.equal(cleanVoiceTune(null), null);
});

test('tuning changes ProBot only; robot 0 turns the effect off', () => {
  const tuned = tunedVoice(probotVoice('probot'), { speed: 1.2, pitch: 1.1, robot: 0 });
  assert.equal(tuned.speed, 1.2);
  assert.equal(tuned.pitch, 1.1);
  assert.equal(tuned.robot, undefined);
  const max = probotVoice('max');
  assert.equal(tunedVoice(max, { speed: 1.2, pitch: 1.1, robot: 0.5 }), max);
});

test('the default tuning is the voice as it comes', () => {
  const voice = probotVoice('probot');
  assert.deepEqual(defaultVoiceTune('probot'), { speed: voice.speed ?? 1, pitch: voice.pitch ?? 1, robot: voice.robotMix ?? 1 });
});
