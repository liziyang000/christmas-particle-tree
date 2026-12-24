(() => {
  'use strict';
  if (qa !== null) return;
  const controls = document.querySelector('#gestures');
  const modes = document.querySelector('#mode-switch');
  const status = document.querySelector('#control-status');
  const camera = document.querySelector('#camera');
  const video = document.querySelector('#webcam');
  let session = null;
  let startWhenVisible = true;
  controls.hidden = false;

  function show(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  function setCameraButton(pressed, text) {
    camera.setAttribute('aria-pressed', String(pressed));
    camera.querySelector('span').textContent = text;
  }

  function stopRecognition() {
    cancelAnimationFrame(session.request);
    session.worker?.terminate();
    session.worker = null;
    motion.burst = null;
  }

  function stop(message = '') {
    if (session) {
      stopRecognition();
      video.srcObject?.getTracks().forEach(track => track.stop());
      video.srcObject = null;
      session = null;
    }
    steer('tree');
    show(message);
    setCameraButton(false, message ? '重试' : '开启相机');
  }

  function facePose({ left, right, jaw, smile, pucker }) {
    if (Math.min(left, right) > .62) return 'tree';
    if (left > .72 && right < .30) return 'winkLeft';
    if (right > .72 && left < .30) return 'winkRight';
    if (pucker > .70 && jaw < .30) return 'kiss';
    if (smile > .55) return 'heart';
    if (jaw > .52) return 'cloud';
    return '';
  }

  function trackFace() {
    let yaw, anchor, candidate, triggerAt, lastTime = -Infinity;
    return face => {
      const now = performance.now();
      // Reacquisition starts a fresh hold and never turns the scene by itself.
      if (!face || now - lastTime > 500) {
        yaw = anchor = candidate = undefined;
      }
      lastTime = now;
      if (!face) return show('请正对摄像头');
      if (elapsed < interactionStart) return show('成树后可嘟嘴送飞吻 · 眨单眼放烟花');

      let turn = 0;
      if (face.yaw === undefined) {
        yaw = anchor = undefined;
      } else {
        yaw = mix(yaw ?? face.yaw, face.yaw, .45);
        anchor ??= yaw;
        if (Math.abs(yaw - anchor) > .035) {
          turn = -2.6 * (yaw - anchor);
          anchor = yaw;
        }
      }

      // Hold times are independent of inference speed. A normal blink is too short to reset.
      const pose = facePose(face);
      const wink = pose === 'winkLeft' || pose === 'winkRight';
      if (candidate !== pose) {
        candidate = pose;
        triggerAt = now + (pose === 'tree' ? 500 : wink ? 180 : 260);
      }
      let shape = motion.shape;
      if (pose && now >= triggerAt) {
        triggerAt = Infinity; // One action per hold.
        if (wink || pose === 'kiss') {
          if (!reducedMotion.matches) {
            motion.burst = { start: elapsed, kiss: pose === 'kiss', side: pose === 'winkLeft' ? -1 : 1 };
          }
        } else {
          shape = pose;
        }
      }
      if (turn || shape !== motion.shape) steer(shape, turn);
      show(shape === 'tree' ? '微笑变爱心 · 张嘴散开 · 转头旋转' : '闭眼半秒变回树 · 转头旋转');
    };
  }

  function trackHand() {
    let anchor, candidate, count = 0;
    return hand => {
      if (!hand) {
        anchor = undefined;
        count = 0;
        show('请将手放入画面');
        return;
      }
      if (elapsed < interactionStart) {
        show('成树后即可互动');
        return;
      }
      // Only track relative movement. Reacquiring the hand must not spin the scene.
      const dx = hand.x === undefined || anchor === undefined ? 0 : hand.x - anchor;
      if (Math.abs(dx) > .018) {
        anchor = hand.x;
        steer(motion.shape, -dx * TAU);
        show(dx > 0 ? '向右旋转' : '向左旋转');
        count = 0;
        return;
      }
      if (hand.x === undefined || anchor === undefined) anchor = hand.x;
      // Require a steady pose so horizontal movement takes priority over shape changes.
      count = candidate === hand.pose ? count + 1 : 1;
      candidate = hand.pose;
      if (count < 3) return;
      if (candidate === 'Heart') {
        steer('heart');
        show('比心 · 握拳变回树');
      } else if (candidate === 'Open_Palm') {
        steer('cloud');
        show('张手散开 · 握拳聚合');
      } else if (candidate === 'Closed_Fist') {
        steer('tree');
        show('握拳聚合 · 左右挥手旋转');
      } else {
        show('比心变爱心 · 握拳聚合');
      }
    };
  }

  function startRecognition() {
    const active = session;
    const face = modes.querySelector(':checked').value === 'face';
    const label = face ? '表情' : '手势';
    show('正在加载' + label + '识别…');
    const recognize = face ? trackFace() : trackHand();
    let worker;
    try {
      worker = active.worker = new Worker(face ? './face-worker.js' : './gesture-worker.js', { type: 'module' });
    } catch {
      stop(label + '识别不可用，请重试');
      return;
    }
    let lastTime = -1, lastFrame = -Infinity;

    // A mode switch keeps the camera session, but invalidates every callback from its old worker.
    const current = () => active === session && active.worker === worker;
    function fail() {
      if (current()) stop(label + '识别失败，请重试');
    }

    // At most one frame in flight, capped at 15 fps even on high-refresh screens.
    async function capture(now) {
      if (!current()) return;
      if (now - lastFrame < 1000 / 15 || video.currentTime === lastTime || video.readyState < 2) {
        active.request = requestAnimationFrame(capture);
        return;
      }
      lastFrame = now;
      lastTime = video.currentTime;
      try {
        const frame = await createImageBitmap(video);
        if (!current()) return frame.close();
        worker.postMessage(frame, [frame]);
      } catch {
        fail();
      }
    }

    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (!current()) return;
      if (data === 'ready') {
        setCameraButton(true, '关闭相机');
        show(face ? '请正对摄像头' : '请将手放入画面');
      } else {
        recognize(data);
      }
      active.request = requestAnimationFrame(capture);
    };
  }

  async function startCamera() {
    if (document.hidden || session) return;
    startWhenVisible = false;
    if (!navigator.mediaDevices?.getUserMedia || location.protocol === 'file:') {
      stop('请用 HTTPS 或 localhost 开启相机');
      return;
    }
    const active = session = {};
    setCameraButton(true, '取消');
    show('请允许使用摄像头');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (active !== session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      video.srcObject = stream;
      if (document.hidden) {
        pauseCamera();
        return;
      }
      stream.getVideoTracks()[0].onended = () => {
        if (active === session) stop('摄像头已断开');
      };
      await video.play();
      if (active !== session) return;
      startRecognition();
    } catch (error) {
      if (active === session) stop(error.name === 'NotAllowedError'
        ? '请允许使用摄像头后重试' : '摄像头不可用，请重试');
    }
  }

  // Only resume a session paused by the page, never a manual stop or a denial.
  function pauseCamera() {
    // Keep an outstanding permission request so returning won't prompt twice.
    if (!video.srcObject) return;
    stop();
    startWhenVisible = true;
  }

  function syncCamera() {
    if (document.hidden) pauseCamera();
    else if (startWhenVisible) startCamera();
  }

  modes.onchange = () => {
    // While permission or playback is pending, startCamera will read the latest selection.
    if (!session?.worker) return;
    stopRecognition();
    startRecognition();
  };
  camera.onclick = () => session ? stop() : startCamera();
  document.addEventListener('visibilitychange', syncCamera);
  window.addEventListener('pagehide', pauseCamera);
  window.addEventListener('pageshow', syncCamera);
  reducedMotion.addEventListener('change', () => stop());
  syncCamera();
})();
