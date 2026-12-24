import { FaceLandmarker, FilesetResolver } from './vendor/mediapipe/vision_bundle.mjs';

const root = new URL('./vendor/mediapipe', import.meta.url).href;
const files = await FilesetResolver.forVisionTasks(root, true);
const recognizer = await FaceLandmarker.createFromOptions(files, {
  baseOptions: { modelAssetPath: root + '/face_landmarker.task', delegate: 'CPU' },
  runningMode: 'VIDEO',
  numFaces: 1,
  outputFaceBlendshapes: true,
  outputFacialTransformationMatrixes: true,
});

self.onmessage = ({ data: frame }) => {
  try {
    const result = recognizer.detectForVideo(frame, performance.now());
    const face = result.faceBlendshapes[0];
    if (!face) return self.postMessage(null);

    const scores = {};
    for (const { categoryName, score } of face.categories) scores[categoryName] = score;
    // Mirror the face's forward axis for the front camera. Keep the mesh in the worker.
    const matrix = result.facialTransformationMatrixes[0]?.data;
    self.postMessage({
      yaw: matrix && Math.atan2(-matrix[8], matrix[10]),
      smile: (scores.mouthSmileLeft + scores.mouthSmileRight) / 2,
      jaw: scores.jawOpen,
      pucker: scores.mouthPucker,
      left: scores.eyeBlinkLeft,
      right: scores.eyeBlinkRight,
    });
  } finally {
    frame.close();
  }
};
self.postMessage('ready');
