// Run in a fresh Life Sound tab via the browser console.
(async () => {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const set = (id, value) => {
    byId(id).value = value;
    byId(id).dispatchEvent(new Event("input"));
  };
  set("speedControl", 50);
  set("gainControl", 1);
  set("polyphony", 16);
  set("playbackPolicy", "alive");
  waveforms.forEach(id => byId(id).checked = true);
  // Stable blocks keep triggering notes at every generation.
  grid = grid.map((row,r) => row.map((_,c) => +(r%4<2 && c%4<2)));
  let calls = 0;
  const original = nextGen;
  nextGen = () => { calls++; return original(); };
  try {
    await audioCtx.suspend();
    startPlayback();
    stopPlayback();
    await Promise.all(Array.from({length:20}, startPlayback));
    check(calls === 1 && voices.size === 16, `Start race: ${calls}, ${voices.size}, ${audioCtx.state}, ${byId("audioStatus").textContent}`);
    const meter = audioCtx.createAnalyser();
    limiter.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    await recordButton.onclick();
    check(recorder.state === "recording", "Recorder failed");
    let peak = 0;
    for (let i=0; i<20; i++) {
      await wait(60);
      check(voices.size <= 16, "Voice overflow");
      meter.getFloatTimeDomainData(samples);
      peak = Math.max(peak, ...samples.map(Math.abs));
    }
    check(peak > 0 && peak < 1, "Output peak " + peak);
    limiter.disconnect(meter);
    set("polyphony", 2);
    check(voices.size <= 2, "Voice reduction");
    stopPlayback();
    const count = calls;
    await wait(150);
    check(!voices.size && calls === count && count > 1, "Stop failed");
    const done = new Promise(resolve => recorder.addEventListener("stop", resolve, {once:true}));
    await recordButton.onclick();
    await done;
    check(!downloadButton.disabled, "Missing download");
    const data = await (await fetch(recordingUrl)).arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(data);
    check(decoded.getChannelData(0).some(v => Math.abs(v) > 0.001), "Silent recording");
    return {calls, peak, seconds:decoded.duration, format:recorder.mimeType};
  } finally {
    stopPlayback();
    nextGen = original;
    if (recorder.state === "recording") recorder.stop();
  }
})()
