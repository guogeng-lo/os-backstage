/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const sound = { on: false, context: null, last: {}, buffers: {} };
const LOUD = { lift: .09, drop: .3, tick: .045, flip: .08, cover: .3, key: .1, stop: .22 };

function playSound(name) {
  if (!sound.on || guide.jump || !sound.buffers[name]) return;
  const context = sound.context;
  const now = context.currentTime;
  if (sound.last[name] !== undefined && now - sound.last[name] < .05) return;
  sound.last[name] = now;
  const source = context.createBufferSource();
  const volume = context.createGain();
  source.buffer = sound.buffers[name];
  volume.gain.value = LOUD[name];
  source.connect(volume).connect(context.destination);
  source.start();
}

function loadSounds() {
  sound.context = new AudioContext();
  return Promise.all(Object.keys(SOUND_FILES).map(name => {
    const bytes = Uint8Array.from(atob(SOUND_FILES[name]), letter => letter.charCodeAt(0));
    return sound.context.decodeAudioData(bytes.buffer).then(buffer => { sound.buffers[name] = buffer; });
  }));
}

function toggleSound() {
  sound.on = !sound.on;
  if (sound.on) (sound.context ? sound.context.resume() : loadSounds()).then(() => playSound('drop'), () => {});
  $('#sound').setAttribute('aria-pressed', sound.on);
  $('#sound').title = sound.on ? '關掉操作音效' : '打開操作音效';
  $('#sound').replaceChildren(icon(sound.on ? 'loud' : 'mute'));
}
