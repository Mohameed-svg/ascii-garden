(function exposeFocusSounds(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.ASCII_GARDEN_FOCUS_SOUNDS = api;
    if (root.document) api.mount(root.document, root);
  }
})(typeof window === 'undefined' ? null : window, function createFocusSoundsModule() {
  const STORAGE_KEY = 'ascii-garden.focus-sounds.v1';
  const DEFAULT_ENVIRONMENT = 'lofi-garden';
  const DEFAULT_VOLUME = 0.35;

  const midiFrequency = (note) => 440 * (2 ** ((note - 69) / 12));
  const clampVolume = (value) => Math.max(0, Math.min(1, Number(value) || 0));

  function createTrack(context) {
    const nodes = new Set();
    const intervals = new Set();
    let stopped = false;

    return {
      add(...items) {
        for (const item of items) if (item) nodes.add(item);
        return items;
      },
      onEnded(source, ownedNodes) {
        source.onended = () => {
          for (const node of ownedNodes) {
            nodes.delete(node);
            try { node.disconnect(); } catch {}
          }
        };
      },
      every(callback, intervalMs) {
        const timer = setInterval(() => {
          if (!stopped && context.state !== 'closed') callback();
        }, intervalMs);
        intervals.add(timer);
        return timer;
      },
      stop() {
        if (stopped) return;
        stopped = true;
        for (const timer of intervals) clearInterval(timer);
        intervals.clear();
        for (const node of nodes) {
          if (typeof node.stop === 'function') {
            try { node.stop(); } catch {}
          }
        }
        for (const node of nodes) {
          try { node.disconnect(); } catch {}
        }
        nodes.clear();
      }
    };
  }

  function createNoiseBuffer(context, seed) {
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let value = seed >>> 0;
    for (let index = 0; index < samples.length; index += 1) {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      samples[index] = (value / 4294967295) * 2 - 1;
    }
    return buffer;
  }

  function createNoiseLayer(context, track, destination, options) {
    const source = context.createBufferSource();
    const highpass = context.createBiquadFilter();
    const lowpass = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = createNoiseBuffer(context, options.seed);
    source.loop = true;
    highpass.type = 'highpass';
    highpass.frequency.value = options.highpass;
    lowpass.type = options.filterType || 'lowpass';
    lowpass.frequency.value = options.cutoff;
    if (options.q) lowpass.Q.value = options.q;
    gain.gain.value = options.level;
    track.add(source, highpass, lowpass, gain);
    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(destination);
    source.start();
    return { source, highpass, lowpass, gain };
  }

  function scheduleTone(context, track, destination, note, at, duration, level, options = {}) {
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    const end = at + duration;
    const attack = Math.min(options.attack || 0.24, duration * 0.3);
    oscillator.type = options.type || 'sine';
    oscillator.frequency.setValueAtTime(options.frequency || midiFrequency(note), at);
    if (options.detune) oscillator.detune.setValueAtTime(options.detune, at);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(options.cutoff || 1700, at);
    filter.Q.setValueAtTime(0.6, at);
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), at + attack);
    envelope.gain.setValueAtTime(Math.max(0.0002, level), Math.max(at + attack, end - 0.34));
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    track.add(oscillator, filter, envelope);
    oscillator.connect(filter);
    filter.connect(envelope);
    envelope.connect(destination);
    track.onEnded(oscillator, [oscillator, filter, envelope]);
    oscillator.start(at);
    oscillator.stop(end + 0.03);
  }

  function createLofiGarden(context, track, destination) {
    createNoiseLayer(context, track, destination, {
      seed: 29, highpass: 420, cutoff: 1800, level: 0.012
    });

    const beatDuration = 60 / 66;
    const chordDuration = beatDuration * 3.72;
    const chords = [
      [50, 57, 62, 64, 69],
      [48, 55, 60, 62, 67],
      [53, 60, 65, 69, 72],
      [55, 62, 67, 69, 74]
    ];
    const melody = [74, 76, 71, 79];
    let beat = 0;
    let nextBeatAt = context.currentTime + 0.12;

    track.every(() => {
      const horizon = context.currentTime + 0.12;
      while (nextBeatAt < horizon) {
        const beatInLoop = beat % 16;
        if (beatInLoop % 4 === 0) {
          const chord = chords[Math.floor(beatInLoop / 4)];
          chord.forEach((note, index) => {
            scheduleTone(context, track, destination, note, nextBeatAt, chordDuration, index === 0 ? 0.035 : 0.023, {
              type: index === 0 ? 'sine' : 'triangle',
              cutoff: index < 2 ? 850 : 1450,
              detune: index % 2 === 0 ? -3 : 3,
              attack: 0.42
            });
          });
          scheduleTone(context, track, destination, chord[0] - 12, nextBeatAt, beatDuration * 2.8, 0.025, {
            type: 'sine', cutoff: 260, attack: 0.08
          });
          scheduleTone(context, track, destination, 41, nextBeatAt, 0.2, 0.012, {
            type: 'sine', frequency: 78, cutoff: 150, attack: 0.025
          });
        }
        if (beatInLoop % 4 === 2) {
          scheduleTone(context, track, destination, melody[Math.floor(beatInLoop / 4)], nextBeatAt, beatDuration * 0.82, 0.015, {
            type: 'sine', cutoff: 1250, attack: 0.07
          });
        }
        beat += 1;
        nextBeatAt += beatDuration;
      }
    }, 35);
  }

  function createRainyWindow(context, track, destination) {
    createNoiseLayer(context, track, destination, {
      seed: 197, highpass: 130, cutoff: 1750, level: 0.19
    });
    createNoiseLayer(context, track, destination, {
      seed: 811, highpass: 1700, cutoff: 3600, filterType: 'lowpass', level: 0.035
    });

    let nextDropAt = context.currentTime + 0.8;
    track.every(() => {
      if (context.currentTime < nextDropAt) return;
      nextDropAt = context.currentTime + 0.7 + Math.random() * 1.25;
      const frequency = 850 + Math.random() * 1250;
      scheduleTone(context, track, destination, 72, context.currentTime + 0.01, 0.14, 0.007, {
        type: 'sine', frequency, cutoff: 2300, attack: 0.018
      });
    }, 220);
  }

  function createForestAmbience(context, track, destination) {
    const wind = createNoiseLayer(context, track, destination, {
      seed: 419, highpass: 55, cutoff: 540, level: 0.15
    });
    const leaves = createNoiseLayer(context, track, destination, {
      seed: 1201, highpass: 520, cutoff: 1500, filterType: 'bandpass', q: 0.55, level: 0.035
    });
    const windLfo = context.createOscillator();
    const windDepth = context.createGain();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.055;
    windDepth.gain.value = 210;
    windLfo.connect(windDepth);
    windDepth.connect(wind.lowpass.frequency);
    track.add(windLfo, windDepth);
    windLfo.start();

    const leafLfo = context.createOscillator();
    const leafDepth = context.createGain();
    leafLfo.type = 'sine';
    leafLfo.frequency.value = 0.09;
    leafDepth.gain.value = 0.013;
    leafLfo.connect(leafDepth);
    leafDepth.connect(leaves.gain.gain);
    track.add(leafLfo, leafDepth);
    leafLfo.start();

    let nextCallAt = context.currentTime + 4.5;
    track.every(() => {
      if (context.currentTime < nextCallAt) return;
      nextCallAt = context.currentTime + 5.5 + Math.random() * 5;
      const startAt = context.currentTime + 0.02;
      const rootNote = 84 + Math.floor(Math.random() * 8);
      scheduleTone(context, track, destination, rootNote, startAt, 0.24, 0.008, {
        type: 'sine', cutoff: 2400, attack: 0.025
      });
      scheduleTone(context, track, destination, rootNote + 3, startAt + 0.16, 0.32, 0.006, {
        type: 'sine', cutoff: 2200, attack: 0.035
      });
      scheduleTone(context, track, destination, rootNote - 2, startAt + 0.39, 0.22, 0.004, {
        type: 'sine', cutoff: 1900, attack: 0.025
      });
    }, 350);
  }

  const ENVIRONMENTS = Object.freeze({
    'lofi-garden': Object.freeze({ name: 'Lo-fi Garden', category: 'WARM KEYS · 66 BPM', build: createLofiGarden }),
    'rainy-window': Object.freeze({ name: 'Rainy Window', category: 'SOFT RAIN · WINDOW TEXTURE', build: createRainyWindow }),
    'forest-ambience': Object.freeze({ name: 'Forest Ambience', category: 'LOW WIND · LEAF CANOPY', build: createForestAmbience })
  });

  function createAudioRuntime(AudioContextClass, options = {}) {
    let environmentId = ENVIRONMENTS[options.environmentId] ? options.environmentId : DEFAULT_ENVIRONMENT;
    let volume = clampVolume(options.volume === undefined ? DEFAULT_VOLUME : options.volume);
    let playback = 'stopped';
    let context = null;
    let outputGain = null;
    let analyser = null;
    let frequencyData = null;
    let activeTrack = null;
    const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};

    const publish = () => {
      try { onStateChange(getState()); } catch {}
    };

    function getState() {
      return Object.freeze({
        environmentId,
        volume,
        playback,
        contextState: context ? context.state : 'closed',
        visualizerSupported: Boolean(analyser && frequencyData),
        supported: typeof AudioContextClass === 'function'
      });
    }

    function getAudioLevels(bucketCount = 18) {
      if (playback !== 'playing' || !context || !analyser || !frequencyData) return null;
      analyser.getByteFrequencyData(frequencyData);
      const count = Math.max(1, Math.min(32, Math.floor(Number(bucketCount) || 18)));
      const levels = [];
      for (let bucket = 0; bucket < count; bucket += 1) {
        const start = Math.floor((bucket / count) * frequencyData.length);
        const end = Math.max(start + 1, Math.floor(((bucket + 1) / count) * frequencyData.length));
        let total = 0;
        for (let index = start; index < end; index += 1) total += frequencyData[index];
        levels.push(total / (end - start) / 255);
      }
      return levels;
    }

    async function disposeContext() {
      const oldContext = context;
      const oldTrack = activeTrack;
      const oldOutputGain = outputGain;
      const oldAnalyser = analyser;
      context = null;
      outputGain = null;
      analyser = null;
      frequencyData = null;
      activeTrack = null;
      if (oldTrack) oldTrack.stop();
      if (oldAnalyser) {
        try { oldAnalyser.disconnect(); } catch {}
      }
      if (oldOutputGain) {
        try { oldOutputGain.disconnect(); } catch {}
      }
      if (oldContext && oldContext.state !== 'closed') {
        try { await oldContext.close(); } catch {}
      }
    }

    async function start(nextEnvironmentId = environmentId) {
      if (!ENVIRONMENTS[nextEnvironmentId]) throw new Error('Choose one of the available focus sounds.');
      if (typeof AudioContextClass !== 'function') {
        throw new Error('Web Audio is not available in this browser. You can still focus without sound.');
      }
      await disposeContext();
      environmentId = nextEnvironmentId;
      try {
        context = new AudioContextClass();
        outputGain = context.createGain();
        analyser = typeof context.createAnalyser === 'function' ? context.createAnalyser() : null;
        outputGain.gain.value = volume;
        if (analyser) {
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.82;
          frequencyData = new Uint8Array(analyser.frequencyBinCount);
          outputGain.connect(analyser);
          analyser.connect(context.destination);
        } else {
          outputGain.connect(context.destination);
        }
        activeTrack = createTrack(context);
        ENVIRONMENTS[environmentId].build(context, activeTrack, outputGain);
        await context.resume();
        if (context.state !== 'running') throw new Error('The browser did not start audio playback. Press Play to try again.');
        playback = 'playing';
        publish();
        return getState();
      } catch (error) {
        await disposeContext();
        playback = 'stopped';
        publish();
        throw error;
      }
    }

    async function pause() {
      if (playback !== 'playing' || !context) return getState();
      await context.suspend();
      playback = 'paused';
      publish();
      return getState();
    }

    async function resume() {
      if (playback !== 'paused' || !context) return getState();
      await context.resume();
      if (context.state !== 'running') throw new Error('The browser could not resume audio playback. Press Resume to try again.');
      playback = 'playing';
      publish();
      return getState();
    }

    async function stop() {
      await disposeContext();
      playback = 'stopped';
      publish();
      return getState();
    }

    async function selectEnvironment(nextEnvironmentId) {
      if (!ENVIRONMENTS[nextEnvironmentId]) throw new Error('Choose one of the available focus sounds.');
      if (nextEnvironmentId === environmentId) return getState();
      const wasPlaying = playback === 'playing';
      environmentId = nextEnvironmentId;
      if (wasPlaying) return start(nextEnvironmentId);
      if (playback === 'paused') await stop();
      publish();
      return getState();
    }

    function setVolume(nextVolume) {
      volume = clampVolume(nextVolume);
      if (outputGain && context) {
        const now = context.currentTime;
        outputGain.gain.setTargetAtTime(volume, now, 0.04);
      }
      publish();
      return getState();
    }

    return Object.freeze({ getState, getAudioLevels, start, pause, resume, stop, selectEnvironment, setVolume });
  }

  function readPreferences(storage) {
    try {
      const saved = JSON.parse(storage.getItem(STORAGE_KEY) || 'null');
      return {
        environmentId: saved && ENVIRONMENTS[saved.environmentId] ? saved.environmentId : DEFAULT_ENVIRONMENT,
        volume: saved && Number.isFinite(Number(saved.volume)) ? clampVolume(Number(saved.volume)) : DEFAULT_VOLUME,
        preference: saved && saved.preference === 'on' ? 'on' : 'off'
      };
    } catch {
      return { environmentId: DEFAULT_ENVIRONMENT, volume: DEFAULT_VOLUME, preference: 'off' };
    }
  }

  function mount(document, window) {
    const elements = {
      panel: document.querySelector('.focus-sounds-panel'),
      environment: document.getElementById('sound-environment'),
      name: document.getElementById('sound-track-name'),
      category: document.getElementById('sound-track-category'),
      trackIndex: document.getElementById('sound-track-index'),
      indicator: document.getElementById('sound-playback-indicator'),
      stateLabel: document.getElementById('sound-state-label'),
      toggle: document.getElementById('sound-toggle'),
      turnOff: document.getElementById('sound-off'),
      volume: document.getElementById('sound-volume'),
      volumeValue: document.getElementById('sound-volume-value'),
      status: document.getElementById('sound-player-status'),
      visualizer: document.getElementById('sound-visualizer')
    };
    if (Object.values(elements).some((element) => !element)) return null;

    let storage;
    try {
      storage = window.localStorage;
    } catch {
      storage = {
        getItem: () => null,
        setItem: () => { throw new Error('LocalStorage is unavailable.'); }
      };
    }
    let preferences = readPreferences(storage);
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const runtime = createAudioRuntime(AudioContextClass, {
      environmentId: preferences.environmentId,
      volume: preferences.volume
    });
    elements.environment.value = preferences.environmentId;
    elements.volume.value = String(Math.round(preferences.volume * 100));

    const setStatus = (message, kind = 'info') => {
      elements.status.textContent = message;
      elements.status.dataset.kind = kind;
    };
    const savePreferences = () => {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify({
          environmentId: preferences.environmentId,
          volume: preferences.volume,
          preference: preferences.preference
        }));
        return true;
      } catch {
        setStatus('Playback works, but this browser could not save the sound preferences.', 'error');
        return false;
      }
    };
    const render = () => {
      const current = runtime.getState();
      const environment = ENVIRONMENTS[current.environmentId];
      const displayState = current.playback === 'stopped' && preferences.preference === 'on' ? 'ready' : current.playback;
      elements.name.textContent = environment.name;
      elements.category.textContent = environment.category;
      elements.trackIndex.textContent = String(Object.keys(ENVIRONMENTS).indexOf(current.environmentId) + 1).padStart(2, '0');
      elements.environment.value = current.environmentId;
      elements.indicator.dataset.state = displayState;
      elements.stateLabel.textContent = displayState === 'playing'
        ? 'PLAYING'
        : displayState === 'paused'
          ? 'PAUSED'
          : displayState === 'ready'
            ? 'READY'
            : 'OFF';
      elements.toggle.textContent = current.playback === 'playing'
        ? 'Pause'
        : current.playback === 'paused'
          ? 'Resume'
          : 'Play';
      elements.toggle.setAttribute('aria-label', current.playback === 'playing'
        ? 'Pause focus sounds'
        : current.playback === 'paused'
          ? 'Resume focus sounds'
          : 'Play focus sounds');
      elements.volume.value = String(Math.round(current.volume * 100));
      elements.volumeValue.value = `${Math.round(current.volume * 100)}%`;
      elements.volumeValue.textContent = `${Math.round(current.volume * 100)}%`;
      elements.turnOff.setAttribute('aria-pressed', String(preferences.preference === 'off' && current.playback === 'stopped'));
      if (elements.visualizer) {
        elements.visualizer.hidden = current.playback !== 'playing' || !current.visualizerSupported;
      }
    };
    let visualizerFrame = null;
    const renderVisualizer = () => {
      visualizerFrame = null;
      if (!elements.visualizer || runtime.getState().playback !== 'playing') return;
      const levels = runtime.getAudioLevels(elements.visualizer.children.length);
      if (!levels) {
        elements.visualizer.hidden = true;
        return;
      }
      elements.visualizer.hidden = false;
      levels.forEach((level, index) => {
        elements.visualizer.children[index].style.setProperty('--level', String(Math.max(.08, level)));
      });
      visualizerFrame = window.requestAnimationFrame(renderVisualizer);
    };
    const persistPlaybackPreference = (preference) => {
      preferences.preference = preference;
      savePreferences();
      render();
    };
    const handlePlaybackError = (error) => {
      if (visualizerFrame !== null) window.cancelAnimationFrame(visualizerFrame);
      visualizerFrame = null;
      setStatus(error instanceof Error ? error.message : 'Audio could not start. Please try again.', 'error');
      render();
    };

    elements.toggle.addEventListener('click', async () => {
      try {
        const playback = runtime.getState().playback;
        if (playback === 'playing') await runtime.pause();
        else if (playback === 'paused') await runtime.resume();
        else await runtime.start(preferences.environmentId);
        preferences.preference = 'on';
        savePreferences();
        setStatus(playback === 'playing' ? `${ENVIRONMENTS[preferences.environmentId].name} is paused.` : `${ENVIRONMENTS[preferences.environmentId].name} is playing independently of your focus timer.`, 'success');
        render();
        if (runtime.getState().playback === 'playing' && visualizerFrame === null) {
          visualizerFrame = window.requestAnimationFrame(renderVisualizer);
        } else if (visualizerFrame !== null) {
          window.cancelAnimationFrame(visualizerFrame);
          visualizerFrame = null;
        }
      } catch (error) {
        handlePlaybackError(error);
      }
    });

    elements.turnOff.addEventListener('click', async () => {
      await runtime.stop();
      if (visualizerFrame !== null) window.cancelAnimationFrame(visualizerFrame);
      visualizerFrame = null;
      persistPlaybackPreference('off');
      setStatus('Audio is off. Your focus session and progress are unchanged.');
    });

    elements.environment.addEventListener('change', async () => {
      const wasPlaying = runtime.getState().playback === 'playing';
      preferences.environmentId = elements.environment.value;
      try {
        await runtime.selectEnvironment(preferences.environmentId);
        savePreferences();
        render();
        if (runtime.getState().playback === 'playing' && visualizerFrame === null) {
          visualizerFrame = window.requestAnimationFrame(renderVisualizer);
        }
        if (wasPlaying) {
          setStatus(`${ENVIRONMENTS[preferences.environmentId].name} is playing.`, 'success');
        } else if (runtime.getState().playback === 'paused') {
          setStatus('Environment changed. Press Play when you’re ready to start the new sound.');
        } else {
          setStatus(preferences.preference === 'on'
            ? 'Environment changed. Press Play when you’re ready to resume sound.'
            : 'Environment ready. Press Play whenever you want sound.');
        }
      } catch (error) {
        handlePlaybackError(error);
      }
    });

    elements.volume.addEventListener('input', () => {
      preferences.volume = Number(elements.volume.value) / 100;
      runtime.setVolume(preferences.volume);
      elements.volumeValue.value = `${elements.volume.value}%`;
      elements.volumeValue.textContent = `${elements.volume.value}%`;
      savePreferences();
    });

    render();
    if (runtime.getState().playback === 'playing') visualizerFrame = window.requestAnimationFrame(renderVisualizer);
    if (preferences.preference === 'on') {
      setStatus('Ready when you are. Press Play to start; audio never starts automatically.');
    } else {
      setStatus('Audio is off. Choose an environment and press Play whenever you’re ready.');
    }
    return Object.freeze({ runtime, elements });
  }

  return Object.freeze({ ENVIRONMENTS, createAudioRuntime, mount });
});
