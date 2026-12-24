(() => {
  'use strict';
  if (qa !== null) return;
  const controls = document.querySelector('#gestures');
  const status = document.querySelector('#hand-status');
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

  function stop(message = '') {
    if (session) {
      cancelAnimationFrame(session.request);
      session.worker?.terminate();
      video.srcObject?.getTracks().forEach(track => track.stop());
      video.srcObject = null;
      session = null;
    }
    steer('tree');
    show(message);
    setCameraButton(false, message ? '重试' : '开启手势');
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

  async function startCamera() {
    if (document.hidden || session) return;
    startWhenVisible = false;
    if (!navigator.mediaDevices?.getUserMedia || location.protocol === 'file:') {
      stop('请用 HTTPS 或 localhost 开启手势');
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
      show('正在加载手势识别…');
      const worker = active.worker = new Worker('./gesture-worker.js', { type: 'module' });
      const recognize = trackHand();
      let lastTime = -1, lastFrame = -Infinity;

      function fail() {
        if (active === session) stop('手势识别失败，请重试');
      }

      // At most one frame in flight, capped at 15 fps even on high-refresh screens.
      async function capture(now) {
        if (active !== session) return;
        if (now - lastFrame < 1000 / 15 || video.currentTime === lastTime || video.readyState < 2) {
          active.request = requestAnimationFrame(capture);
          return;
        }
        lastFrame = now;
        lastTime = video.currentTime;
        try {
          const frame = await createImageBitmap(video);
          if (active !== session) return frame.close();
          worker.postMessage(frame, [frame]);
        } catch {
          fail();
        }
      }

      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        if (active !== session) return;
        if (data === 'ready') {
          setCameraButton(true, '关闭手势');
          show('请将手放入画面');
        } else {
          recognize(data);
        }
        active.request = requestAnimationFrame(capture);
      };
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

  camera.onclick = () => session ? stop() : startCamera();
  document.addEventListener('visibilitychange', syncCamera);
  window.addEventListener('pagehide', pauseCamera);
  window.addEventListener('pageshow', syncCamera);
  reducedMotion.addEventListener('change', () => stop());
  syncCamera();
})();
