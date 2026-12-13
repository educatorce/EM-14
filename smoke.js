// Run in a fresh Life Sound tab via the browser console.
(async () => {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const set = (id, value) => {
    byId(id).value = value;
    byId(id).dispatchEvent(new Event("input"));
  };
  // Replacing a sustained chord used to cause an abrupt jump at 300 ms.
  // Route only the synchronous note creation to the offline audio graph.
  async function checkVoiceReplacement() {
    const offline = new OfflineAudioContext(2, 48000, 48000);
    function chord() {
      const liveContext = audioCtx;
      const liveFilter = filter;
      try {
        audioCtx = offline;
        filter = offline.destination;
        for (const note of [60,64,67,72]) playNote(note, 12);
      } finally {
        audioCtx = liveContext;
        filter = liveFilter;
      }
    }
    chord();
    const pauses = [0.3, 0.6, 0.9].map(time => offline.suspend(time));
    const rendering = offline.startRendering();
    for (const pause of pauses) {
      await pause;
      chord();
      await offline.resume();
    }
    const samples = (await rendering).getChannelData(0);
    let jump = 0;
    for (let i=1; i<samples.length; i++) {
      jump = Math.max(jump, Math.abs(samples[i] - samples[i-1]));
    }
    check(jump > 0.001 && jump < 0.05, "Chord discontinuity: " + jump);
    voices.clear();
  }
  await checkVoiceReplacement();
  set("bpm",120);
  for (const div of [1,2,3,4]) {
    set("division",div);
    check(intervalMs() === 500/div,"Tempo");
  }
  set("low",3);
  set("high",5);
  for (const mode of byId("pitchMapping").options) {
    set("pitchMapping",mode.value);
    for (let root=0;root<12;root++) {
      set("root",root);
      for (let r=0;r<30;r++) for(let c=0;c<30;c++) {
        const note = getNote(r,c);
        check(note>=48 && note<84 && scales.Major.includes((note-root)%12),"Pitch "+mode.value);
      }
    }
  }
  set("pitchMapping","xy");
  set("root",0);
  byId("clearBtn").click();
  grid[5][5] = 1;
  await startPlayback();
  byId("stopBtn").click();
  check(!grid.flat().some(Boolean), "Stop restored an extinct cell");
  check(!running && timer === null && generation === 0, "Stop did not reset transport");

  function chooseInstrument(name) {
    instrument.value = name;
    updateInstrument();
  }
  // A stamp that crosses the border must evolve just like one in the center.
  for (const [category, entries] of patternGroups) {
    for (const entry of entries) {
      byId("clearBtn").click();
      selectTool(parsePattern(...entry));
      stampCells(0,0,(x,y) => setCell(x,y,1));
      const original = JSON.stringify(grid);
      check(grid.flat().filter(Boolean).length === activePattern.cells.length, entry[0]);
      if (category === "Estáticos" || category === "Osciladores") {
        for (let n=0;n<(entry[2] || 1);n++) grid = nextGen();
        check(original === JSON.stringify(grid), "Period: " + entry[0]);
      }
    }
  }
  const target = canvas.getBoundingClientRect();
  const release = {pointerId:1, clientX:target.left+target.width/2, clientY:target.top+target.height/2};
  byId("clearBtn").click();
  strokes.set(1, {x:15,y:15});
  canvas.onpointerup(release);
  check(!activePattern && grid.flat().filter(Boolean).length === 7, "One-shot Diehard placement");
  check(!strokes.size && !hoverCell, "Pattern preview cleared");
  chooseInstrument("chords");
  check(chordNotes(60).join() === "60,64,67", "Major triad");
  set("inversion",1);
  check(chordNotes(62).join() === "65,69,74", "Minor triad inversion");
  set("inversion",0);
  set("harmonicRhythm","1");
  const sounding = () => [...voices].flatMap(voice => [...voice.oscillators].map(osc =>
    Math.round(69 + 12*Math.log2(osc.frequency.value/440))));
  for (const [column,expected] of [[0,"48,52,55"],[13,"53,57,60"],[18,"55,59,62"],[0,"48,52,55"]]) {
    playEvents([column],performance.now());
    check(voices.size === 1 && sounding().join() === expected, "Incomplete harmonic transition");
  }
  set("root",2);
  set("scaleSelect","Minor");
  playEvents([0],performance.now());
  check(sounding().join() === "50,53,57", "D minor");
  set("root",0);
  set("scaleSelect","Major");
  set("harmonicRhythm","4");
  resetHarmony();
  playEvents([0],performance.now());
  const firstChord = currentChord;
  generation += 1;
  playEvents([18],performance.now());
  check(currentChord === firstChord, "Harmonic rhythm");
  generation += 3;
  playEvents([18],performance.now());
  check(lastDegree === 4 && currentChord !== firstChord, "Fourth step");
  set("harmonicRhythm","change");
  const heldChord = currentChord;
  playEvents([19],performance.now());
  check(currentChord === heldChord, "Repeated degree");
  set("harmonyMode","density");
  check(populationDegree({population:6}) === 1 && populationDegree({population:36}) === 0,"Density");
  set("harmonyMode","center");
  check(populationDegree({population:3,center:29}) === 6,"Center");
  set("harmonyMode","activity");
  check(populationDegree({population:5,balance:-1}) === 4,"Decline");
  set("harmonyMode","regions");
  set("harmonicRhythm","4");
  stopPlayback();
  chooseInstrument("bass");
  playEvents([2,0,4],performance.now());
  check(voices.size === 1 && lastBass === 36, "Bass priority");
  set("drumMode","regions");
  chooseInstrument("drums");
  set("polyphony",8);
  playEvents([0,1,150,300,450,600,750],performance.now());
  check(voices.size === 6, "Percussion bands");
  byId("clearBtn").click();
  set("drumMode","scan");
  set("evolution","hold");
  set("stepCount",4);
  updateDrumMode();
  grid[29][0] = grid[28][1] = grid[15][10] = 1;
  const fixed = JSON.stringify(grid);
  advance();
  check(currentStep === 0 && voices.size === 1 && [...voices][0].band === 5,"First step, one kick");
  trimVoices(0);
  advance();
  check(currentStep === 1 && voices.size === 1 && [...voices][0].band === 3,"Snare at step two");
  pausePlayback();
  advance();
  check(currentStep === 2 && !voices.size && generation === 0,"Empty step after pause");
  check(JSON.stringify(grid) === fixed,"Fixed pattern evolved");
  stopPlayback();
  check(scanTick === 0 && currentStep === -1,"Stop resets scan");
  set("scanDirection","reverse");
  advance();
  check(currentStep === 3,"Reverse");
  stopPlayback();
  set("scanDirection","bounce");
  set("evolution","cycle");
  const positions = [];
  for (let i=0;i<6;i++) {
    advance();
    positions.push(currentStep);
    check(generation === (i===5 ? 1 : 0),"Cycle timing");
  }
  check(positions.join() === "0,1,2,3,2,1","Bounce endpoints");
  stopPlayback();
  set("scanDirection","forward");
  set("stepCount",16);
  set("drumLevel5",0);
  playDrumEvents([750],performance.now());
  check(!voices.size,"Zero volume");
  set("drumLevel5",100);
  byId("mute5").click();
  playDrumEvents([750],performance.now());
  check(!voices.size,"Muted kick");
  byId("mute5").click();
  byId("solo3").click();
  playDrumEvents([0,450,750],performance.now());
  check(voices.size===1 && [...voices][0].band===3,"Snare solo");
  byId("solo3").click();
  stopPlayback();
  chooseInstrument("melody");
  set("polyphony",4);

  byId("randomBtn").click();
  await startPlayback(true);
  check(generation === 1 && !running && timer === null,"Single step");
  await startPlayback();
  pausePlayback();
  const paused = generation;
  await wait(300);
  check(generation === paused && paused === 2,"Pause");
  grid[0][0] = 1 - grid[0][0];
  const stoppedGrid = JSON.stringify(grid);
  byId("stopBtn").click();
  byId("stopBtn").click();
  check(generation === 0 && JSON.stringify(grid) === stoppedGrid, "Stop changed the paused grid");
  check(byId("playText").textContent === "Iniciar", "Stop left playback paused");
  const musicalState = () => JSON.stringify([
    grid, generation, ...["bpm", "division", "root", "scaleSelect", "low", "high", "duration"]
      .map(id => byId(id).value)
  ]);
  const beforePreset = musicalState();
  for (const preset of ["pulse","bells","ambient"]) {
    byId("preset").value = preset;
    byId("preset").dispatchEvent(new Event("change"));
    check(musicalState() === beforePreset && !running, "Preset changed musical settings");
  }
  set("attack",50);
  check(byId("preset").value === "custom", "Edited preset");

  set("pitchMapping","neighbors");
  byId("inspectBtn").click();
  const rect = canvas.getBoundingClientRect();
  canvas.dispatchEvent(new PointerEvent("pointerdown", {
    clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2
  }));
  const { x, y } = inspectedCell;
  check(byId("cellInfo").textContent.endsWith(getNeighbors(y,x) + " vecinos"), "Inspect context");
  canvas.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowRight"}));
  check(inspectedCell.x === x+1, "Keyboard inspection");
  check(JSON.stringify(grid) === stoppedGrid, "Inspect altered the pattern");
  byId("inspectBtn").click();
  set("pitchMapping","xy");

  set("delayDivision",1);
  check(delaySeconds() === 0.5, "Delay at 120 BPM");
  set("bpm",300);
  set("division",4);
  set("delayDivision",3);
  check(Math.abs(delaySeconds() - 1/15) < 1e-9, "Sync delay after tempo and subdivision change");

  set("attack",5);
  set("release",10);
  set("duration",50);
  set("panWidth",100);
  await wait(100); // Let notes released by the previous transport check finish.
  set("delayMix",70);
  set("delayFeedback",0);
  resetDelay();
  const wet = delayGraph.wet;
  const channels = audioCtx.createChannelSplitter(2);
  const left = audioCtx.createAnalyser(), right = audioCtx.createAnalyser();
  left.fftSize = right.fftSize = 8192;
  wet.connect(channels);
  channels.connect(left,0);
  channels.connect(right,1);
  playNote(69,0);
  const voice = voices.values().next().value;
  check(voice.panner.pan.value === -1 && Math.abs(voice.end - voice.start - 0.065) < 1e-9,
    "Voice pan or envelope duration");
  let leftPeak = 0, rightPeak = 0;
  const frame = new Float32Array(left.fftSize);
  for (let i=0; i<25; i++) {
    await wait(16);
    left.getFloatTimeDomainData(frame);
    leftPeak = Math.max(leftPeak, ...frame.map(Math.abs));
    right.getFloatTimeDomainData(frame);
    rightPeak = Math.max(rightPeak, ...frame.map(Math.abs));
  }
  check(leftPeak > 0.005 && rightPeak < 0.001, `Wet delay audio or stereo pan: ${leftPeak}, ${rightPeak}`);
  wet.disconnect(channels);
  channels.disconnect();
  set("duration",1000);
  set("delayFeedback",55);
  set("delayMix",42);
  set("gainControl", 1);
  set("polyphony", 16);
  set("playbackPolicy", "alive");
  for (const id of waveforms) {
    byId(id).checked = true;
    set(id + "Level", 100);
  }
  // Stable blocks keep triggering notes at every generation.
  grid = grid.map((row,r) => row.map((_,c) => +(r%4<2 && c%4<2)));
  let calls = 0;
  const original = nextGen;
  nextGen = () => { calls++; return original(); };
  try {
    await audioCtx.suspend();
    startPlayback();
    stopPlayback();
    await Promise.all(Array.from({length:20}, () => startPlayback()));
    const playingTimer = timer;
    const playingGrid = grid;
    byId("preset").value = "ambient";
    byId("preset").dispatchEvent(new Event("change"));
    check(running && timer === playingTimer && grid === playingGrid, "Preset interrupted playback");
    for (const id of waveforms) {
      byId(id).checked = true;
      set(id + "Level", 100);
    }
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
