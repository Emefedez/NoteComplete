import test from 'node:test';
import assert from 'node:assert/strict';
import { prefabSearchAutofocus } from './prefabs.js';

test('prefab search autofocus: on for desktop and Android, off where focusing raises the iOS keyboard', () => {
  assert.equal(prefabSearchAutofocus({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130', platform: 'Linux x86_64', maxTouchPoints: 0 }), true);
  assert.equal(prefabSearchAutofocus({ userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S938B) Chrome/130', platform: 'Linux armv81', maxTouchPoints: 5 }), true);
  assert.equal(prefabSearchAutofocus({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', platform: 'MacIntel', maxTouchPoints: 0 }), true);
  assert.equal(prefabSearchAutofocus({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }), false);
  assert.equal(prefabSearchAutofocus({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', platform: 'iPad', maxTouchPoints: 5 }), false);
  assert.equal(prefabSearchAutofocus({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', platform: 'MacIntel', maxTouchPoints: 5 }), false);
});
