import test from 'node:test';
import assert from 'node:assert/strict';
import { pixelsToNormalized, normalizedToMindARPlane } from './index.js';

test('pixelsToNormalized converts 1000x1400 reference rect accurately', () => {
  const norm = pixelsToNormalized(
    { x: 200, y: 350, width: 600, height: 400 },
    1000,
    1400
  );
  assert.equal(norm.normX, 0.2);
  assert.equal(norm.normY, 0.25);
  assert.equal(norm.normWidth, 0.6);
  assert.ok(Math.abs(norm.normHeight - 0.285714) < 1e-5);
});

test('normalizedToMindARPlane centers a full-frame overlay at (0, 0)', () => {
  const plane = normalizedToMindARPlane(
    {
      normX: 0,
      normY: 0,
      normWidth: 1,
      normHeight: 1,
      rotationDeg: 0,
      scale: 1,
    },
    5 / 7
  );
  assert.equal(plane.position.x, 0);
  assert.equal(plane.position.y, 0);
  assert.equal(plane.width, 1);
  assert.ok(Math.abs(plane.height - 1.4) < 1e-5);
});
