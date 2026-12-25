const test = require('node:test');
const assert = require('node:assert/strict');
const focusSounds = require('../focus-sounds.js');

class FakeAudioParam {
  constructor(value = 0) { this.value = value; }
  setValueAtTime(value) { this.value = value; }
  setTargetAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
  exponentialRampToValueAtTime(value) { this.value = value; }
}

class FakeAudioNode {
  constructor() {
    this.connections = [];
    this.disconnectCount = 0;
    this.started = false;
    this.stopped = false;
    this.frequency = new FakeAudioParam(440);
    this.detune = new FakeAudioParam();
    this.Q = new FakeAudioParam(1);
    this.gain = new FakeAudioParam(1);
  }
  connect(node) { this.connections.push(node); return node; }
  disconnect() { this.disconnectCount += 1; this.connections = []; }
  start() { this.started = true; }
  stop() {
    if (this.stopped) throw new Error('source already stopped');
    this.stopped = true;
    if (typeof this.onended === 'function') this.onended();
  }
}

class FakeAudioContext {
  static instances = [];
  constructor() {
    this.state = 'suspended';
    this.currentTime = 0;
    this.sampleRate = 200;
    this.destination = new FakeAudioNode();
    this.nodes = [];
    FakeAudioContext.instances.push(this);
  }
  createGain() { return this.addNode(new FakeAudioNode()); }
  createOscillator() { return this.addNode(new FakeAudioNode()); }
  createBiquadFilter() { return this.addNode(new FakeAudioNode()); }
  createAnalyser() {
    const node = this.addNode(new FakeAudioNode());
    node.fftSize = 128;
    node.frequencyBinCount = 64;
    node.getByteFrequencyData = (data) => data.fill(96);
    return node;
  }
  createBufferSource() { return this.addNode(new FakeAudioNode()); }
  createBuffer(_channels, length) {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  }
  addNode(node) { this.nodes.push(node); return node; }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.state = 'closed'; }
}

test('all three original environments are available and playback waits for an explicit start', async () => {
  FakeAudioContext.instances = [];
  assert.deepEqual(Object.keys(focusSounds.ENVIRONMENTS), ['lofi-garden', 'rainy-window', 'forest-ambience']);

  const runtime = focusSounds.createAudioRuntime(FakeAudioContext);
  assert.equal(runtime.getState().playback, 'stopped');
  assert.equal(FakeAudioContext.instances.length, 0);

  await runtime.start('lofi-garden');
  assert.equal(runtime.getState().playback, 'playing');
  assert.equal(runtime.getState().contextState, 'running');
  assert.equal(runtime.getAudioLevels(4).length, 4);
  assert.ok(runtime.getAudioLevels(4).every((level) => level > 0));
  assert.ok(FakeAudioContext.instances[0].nodes.length >= 5);
  await runtime.stop();
});

test('pause, resume, and volume update the active AudioContext', async () => {
  FakeAudioContext.instances = [];
  const runtime = focusSounds.createAudioRuntime(FakeAudioContext);
  await runtime.start('lofi-garden');
  await runtime.pause();
  assert.equal(runtime.getState().playback, 'paused');
  assert.equal(runtime.getAudioLevels(), null);
  assert.equal(runtime.getState().contextState, 'suspended');

  await runtime.resume();
  assert.equal(runtime.getState().playback, 'playing');
  assert.equal(runtime.getState().contextState, 'running');

  runtime.setVolume(0.72);
  assert.equal(runtime.getState().volume, 0.72);
  assert.equal(FakeAudioContext.instances[0].nodes[0].gain.value, 0.72);
  await runtime.stop();
});

test('changing environments while playing closes the previous context and starts only the new environment', async () => {
  FakeAudioContext.instances = [];
  const runtime = focusSounds.createAudioRuntime(FakeAudioContext);
  await runtime.start('rainy-window');
  const firstContext = FakeAudioContext.instances[0];
  assert.equal(runtime.getState().environmentId, 'rainy-window');

  await runtime.selectEnvironment('forest-ambience');
  assert.equal(firstContext.state, 'closed');
  assert.equal(runtime.getState().environmentId, 'forest-ambience');
  assert.equal(runtime.getState().playback, 'playing');
  assert.equal(FakeAudioContext.instances.length, 2);
  assert.ok(firstContext.nodes.every((node) => node.disconnectCount > 0));
  await runtime.stop();
});

test('changing environments while paused stops the old sound without starting a replacement', async () => {
  FakeAudioContext.instances = [];
  const runtime = focusSounds.createAudioRuntime(FakeAudioContext);
  await runtime.start('lofi-garden');
  const previousContext = FakeAudioContext.instances[0];
  await runtime.pause();
  await runtime.selectEnvironment('rainy-window');

  assert.equal(previousContext.state, 'closed');
  assert.equal(runtime.getState().environmentId, 'rainy-window');
  assert.equal(runtime.getState().playback, 'stopped');
  assert.equal(runtime.getAudioLevels(), null);
  assert.equal(FakeAudioContext.instances.length, 1);
});

test('turning audio off closes the context, clears the track nodes, and supports browsers without Web Audio', async () => {
  FakeAudioContext.instances = [];
  const runtime = focusSounds.createAudioRuntime(FakeAudioContext);
  await runtime.start('forest-ambience');
  const context = FakeAudioContext.instances[0];
  await runtime.stop();
  assert.equal(context.state, 'closed');
  assert.ok(context.nodes.every((node) => node.disconnectCount > 0));
  assert.equal(runtime.getState().playback, 'stopped');

  const unsupported = focusSounds.createAudioRuntime(null);
  await assert.rejects(unsupported.start('lofi-garden'), /Web Audio is not available/);
  assert.equal(unsupported.getState().playback, 'stopped');
});
