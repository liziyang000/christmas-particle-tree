import { FilesetResolver, GestureRecognizer } from './vendor/mediapipe/vision_bundle.mjs';

// Run inference away from the WebGL animation. Only a pose and a palm position leave this worker.
const root = new URL('./vendor/mediapipe', import.meta.url).href;
const files = await FilesetResolver.forVisionTasks(root, true);
const recognizer = await GestureRecognizer.createFromOptions(files, {
  baseOptions: { modelAssetPath: root + '/gesture_recognizer.task', delegate: 'CPU' },
  runningMode: 'VIDEO',
  numHands: 2,
  minHandDetectionConfidence: .4,
});

// MediaPipe normalizes x and y separately. Compare actual distances in units of palm size.
function isHeart(hands, width, height) {
  const distance = (a, b) => Math.hypot((a.x - b.x) * width, (a.y - b.y) * height);
  const size = h => Math.max(distance(h[0], h[9]), distance(h[5], h[17]));
  const [a, b] = hands;
  if (b) {
    // The two index fingers form the notch, the thumbs meet at the bottom.
    const scale = (size(a) + size(b)) / 2;
    const gap = (a[4].y + b[4].y - a[8].y - b[8].y) * height / 2;
    if (distance(a[0], b[0]) > 1.4 * scale && gap > .36 * scale &&
        distance(a[4], b[4]) < .82 * scale && distance(a[8], b[8]) < .78 * scale) return true;
  }

  // For a finger heart the thumb and index extend past the three curled fingers.
  return hands.some(h => {
    const palm = size(h);
    const reach = i => distance(h[0], h[i]);
    const pair = Math.min(reach(4), reach(8));
    const folded = (reach(12) + reach(16) + reach(20)) / 3;
    return distance(h[4], h[8]) < .76 * palm && pair > 1.2 * palm &&
      pair - folded > .28 * palm && reach(8) > reach(6) + .06 * palm;
  });
}

self.onmessage = ({ data: frame }) => {
  try {
    const result = recognizer.recognizeForVideo(frame, performance.now());
    const hand = result.landmarks[0];
    if (!hand) {
      self.postMessage(null);
      return;
    }
    if (isHeart(result.landmarks, frame.width, frame.height)) {
      self.postMessage({ pose: 'Heart' });
      return;
    }
    // With two hands in view, landmark ordering can switch from frame to frame.
    if (result.landmarks.length > 1) {
      self.postMessage({ pose: '' });
      return;
    }
    const best = result.gestures[0]?.[0];
    // Mirror the front camera. Knuckles move much less than fingertips when forming a fist.
    const x = 1 - (hand[5].x + hand[9].x + hand[13].x + hand[17].x) / 4;
    self.postMessage({ x, pose: best?.score >= .55 ? best.categoryName : '' });
  } finally {
    frame.close();
  }
};
self.postMessage('ready');
