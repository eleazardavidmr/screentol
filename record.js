(() => {
  'use strict';

  const startBtn = document.getElementById('startRecBtn');
  const stopBtn = document.getElementById('stopRecBtn');
  const discardBtn = document.getElementById('discardRecBtn');
  const downloadBtn = document.getElementById('downloadRecBtn');
  const idlePanel = document.getElementById('recordIdle');
  const activePanel = document.getElementById('recordActive');
  const resultPanel = document.getElementById('recordResult');
  const timerEl = document.getElementById('recTimerBig');
  const preview = document.getElementById('recordPreview');
  const unsupportedEl = document.getElementById('recordUnsupported');
  const toast = document.getElementById('toast');

  let stream = null;
  let recorder = null;
  let chunks = [];
  let startTime = 0;
  let timerInterval = null;
  let recordedBlob = null;
  let recordedUrl = null;

  const supported = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.MediaRecorder);
  if (!supported) {
    startBtn.disabled = true;
    unsupportedEl.hidden = false;
  }

  let toastTimer = null;
  function showToast(msg, ms = 2500) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
  }

  function pickMimeType() {
    const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    return candidates.find(t => MediaRecorder.isTypeSupported(t)) || '';
  }

  function showPanel(panel) {
    [idlePanel, activePanel, resultPanel].forEach(p => { p.hidden = p !== panel; });
  }

  function formatTime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  async function startRecording() {
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    } catch (err) {
      if (err.name !== 'NotAllowedError') showToast('Could not start screen recording');
      return;
    }

    chunks = [];
    const mimeType = pickMimeType();
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch (err) {
      showToast('Recording not supported in this browser');
      stream.getTracks().forEach(t => t.stop());
      stream = null;
      return;
    }

    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = finishRecording;

    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    });

    recorder.start();
    startTime = Date.now();
    timerEl.textContent = '00:00';
    timerInterval = setInterval(() => {
      timerEl.textContent = formatTime(Date.now() - startTime);
    }, 500);
    showPanel(activePanel);
  }

  function stopRecording() {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }

  function finishRecording() {
    clearInterval(timerInterval);
    stream.getTracks().forEach(t => t.stop());
    stream = null;

    const type = recorder.mimeType || 'video/webm';
    recordedBlob = new Blob(chunks, { type });
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    recordedUrl = URL.createObjectURL(recordedBlob);
    preview.src = recordedUrl;
    showPanel(resultPanel);
  }

  function discardRecording() {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    recordedUrl = null;
    recordedBlob = null;
    preview.removeAttribute('src');
    preview.load();
    showPanel(idlePanel);
  }

  function downloadRecording() {
    if (!recordedBlob) return;
    const ext = type => (type || '').includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = recordedUrl;
    a.download = `screen-recording-${Date.now()}.${ext(recordedBlob.type)}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Downloaded');
  }

  startBtn.addEventListener('click', startRecording);
  stopBtn.addEventListener('click', stopRecording);
  discardBtn.addEventListener('click', discardRecording);
  downloadBtn.addEventListener('click', downloadRecording);
})();
