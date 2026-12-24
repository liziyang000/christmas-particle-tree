import { FilesetResolver, GestureRecognizer } from './vendor/mediapipe/vision_bundle.mjs';

const root = new URL('./vendor/mediapipe', import.meta.url).href;

export function createRecognizer(files, canvas) {
  return GestureRecognizer.createFromOptions(files, {
    canvas,
    baseOptions: { modelAssetPath: root + '/gesture_recognizer.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: .4,
  });
}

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

export function detect(recognizer, frame) {
  const result = recognizer.recognizeForVideo(frame, performance.now());
  const hand = result.landmarks[0];
  if (!hand) return null;
  if (isHeart(result.landmarks, frame.videoWidth ?? frame.width, frame.videoHeight ?? frame.height)) {
    return { pose: 'Heart' };
  }
  // With two hands in view, landmark ordering can switch from frame to frame.
  if (result.landmarks.length > 1) return { pose: '' };
  const best = result.gestures[0]?.[0];
  // Mirror the front camera. Knuckles move much less than fingertips when forming a fist.
  const x = 1 - (hand[5].x + hand[9].x + hand[13].x + hand[17].x) / 4;
  return { x, pose: best?.score >= .55 ? best.categoryName : '' };
}

if (typeof document === 'undefined') {
  const recognizer = await createRecognizer(await FilesetResolver.forVisionTasks(root, true));
  self.onmessage = ({ data: frame }) => {
    try {
      self.postMessage(detect(recognizer, frame));
    } finally {
      frame.close();
    }
  };
  self.postMessage('ready');
}
