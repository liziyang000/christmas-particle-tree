import { FaceLandmarker, FilesetResolver } from './vendor/mediapipe/vision_bundle.mjs';

const root = new URL('./vendor/mediapipe', import.meta.url).href;

export function createRecognizer(files, canvas) {
  return FaceLandmarker.createFromOptions(files, {
    canvas,
    baseOptions: { modelAssetPath: root + '/face_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
  });
}

export function detect(recognizer, frame) {
  const result = recognizer.detectForVideo(frame, performance.now());
  const face = result.faceBlendshapes[0];
  if (!face) return null;

  const scores = {};
  for (const { categoryName, score } of face.categories) scores[categoryName] = score;
  // Mirror the face's forward axis for the front camera.
  const matrix = result.facialTransformationMatrixes[0]?.data;
  return {
    yaw: matrix && Math.atan2(-matrix[8], matrix[10]),
    roll: matrix && Math.atan2(matrix[1], matrix[0]),
    browUp: (scores.browInnerUp + scores.browOuterUpLeft + scores.browOuterUpRight) / 3,
    browDown: (scores.browDownLeft + scores.browDownRight) / 2,
    smile: (scores.mouthSmileLeft + scores.mouthSmileRight) / 2,
    jaw: scores.jawOpen,
    pucker: scores.mouthPucker,
    left: scores.eyeBlinkLeft,
    right: scores.eyeBlinkRight,
  };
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
