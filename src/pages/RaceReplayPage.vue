<template>
  <!-- Theater-style race replay: the 3D map (utils/replayMap.js, a canvas) fills the window; timing, options, results and
       help float over it as see-through panels (drawers on a phone), under a header and above the playback/charts bar. Races come from a
       dropped collector .json for now (utils/raceReplay.js turns it into time series). -->
  <div ref="root" class="replay" :class="{ compact, immersive }" :style="rootStyle">
    <canvas id="map" ref="canvas" tabindex="0" role="img"
            aria-label="3D track map with racer positions. Drag to rotate, shift-drag to pan, scroll to zoom, up and down arrows tilt, left and right arrows skip 5 seconds, plus and minus zoom."></canvas>
    <div v-if="!race && !route.params.raceId" class="empty" :style="{ top: `${barH}px`, bottom: `${botH}px` }">
      <strong>Drop a race_*.json here</strong>
    </div>

    <!-- a double-tap on the map: the sides show which way and how far it skipped (repeats add up), the middle play or pause -->
    <div v-if="tapFx" :key="tapFx.n" class="tapfx" :class="tapFx.side" aria-hidden="true">
      <span v-if="tapFx.side === 'middle'" class="tapfx-play"><PlayIcon :playing="!tapFx.playing" :size="34" /></span>
      <span v-else class="tapfx-skip"><span class="chev">{{ tapFx.side === 'left' ? '«' : '»' }}</span><b>{{ tapFx.secs }} s</b></span>
    </div>

    <div v-if="info" class="tip infotip" :class="{ fit: info.fit }" role="tooltip" :style="info.style" v-html="typeof info.text === 'function' ? info.text() : info.text"></div>

    <!-- hover card for the map -->
    <div v-if="card" id="maptip" class="tip cartip" :style="card.style">
      <div class="who"><span class="big">P{{ card.sample.position }}</span><div>{{ card.name }}<div v-if="card.car" class="car">{{ card.car }}</div></div></div>
      <dl>
        <template v-for="[k, v] in card.rows" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></template>
        <dt :title="card.approx ? APPROX_TITLE : null">Slip<span v-if="card.approx" class="approxmark"> ≈</span></dt>
        <dd>{{ maxSlip(card.sample) == null ? '—' : fmtPct(maxSlip(card.sample)) }} <span class="wheels" style="margin-left: 6px"><i v-for="(bg, w) in wheels(card.sample.slip)" :key="w" :style="{ background: bg }"></i></span></dd>
      </dl>
      <div v-if="card.approx" class="note"><span class="approxmark">≈</span> Approximate: only {{ recorderName }}'s slip is exact in this replay.</div>
    </div>

    <header id="bar" ref="bar" class="glass">
      <button id="racelink" type="button" title="Back" aria-label="Back" @click="goBack">
        <svg width="14" height="24" viewBox="0 0 14 24" aria-hidden="true"><path d="M11 3L3 12l8 9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <!-- the track, then the race facts: in the bar's row on desktop, a subtitle under the track on a phone -->
      <div id="titleblock">
        <h1 id="title">{{ race ? race.track : 'Race replay' }}</h1>
        <span id="facts">
          <span v-if="race" id="meta" class="ov">{{ race.racers.length }} racers · {{ fmtT(race.end) }}</span>
          <span id="loadmsg" :class="{ err: mapError || loadError }">{{ mapError || loadError || loadMsg }}</span>
        </span>
      </div>
      <!-- compact: the panel switches live in the icon rail (below), and the bars can be hidden for a full-screen map -->
      <button v-if="compact" id="immbtn" class="cbtn" type="button" aria-label="Full-screen map" title="Full-screen map" @click="immersive = true">
        <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <!-- the page's controls, together at the far right -->
      <div id="panelmenu" class="right">
        <fieldset class="show" aria-label="Show panels">
          <label v-for="p in SHOW" :key="p.key">
            <input :id="p.id" v-model="vis[p.key]" type="checkbox"><span class="ov">{{ p.label }}</span>
          </label>
        </fieldset>
        <label class="row" for="opacity"><span class="ov faint">Panels</span>
          <input id="opacity" v-model.number="opacity" type="range" min="20" max="95" step="5" style="width:110px" :style="fill(opacity, 20, 95)">
          <span class="num" style="width:34px">{{ opacity }}%</span>
        </label>
      </div>
    </header>

    <!-- compact (phones): an icon per panel down the right edge; each opens its panel as a drawer beside the rail -->
    <nav v-if="compact" id="rail" class="glass" aria-label="Panels">
      <button v-for="p in SHOW" :key="p.key" type="button" class="railbtn" :class="{ on: vis[p.key] }" :aria-pressed="vis[p.key]"
              :aria-label="p.label" :title="p.label" @click="vis[p.key] = !vis[p.key]"><RailIcon :k="p.key" /></button>
    </nav>

    <section id="pTiming" ref="timingEl" class="glass float" :class="{ off: !vis.timing, dragging: dragging === 'timing', folded: folded.has('timing') }"
             :style="panelStyle('timing')" aria-label="Roster">
      <div class="ph" title="Drag to move · double-click to put back" @pointerdown="startDrag('timing', $event)" @dblclick="unpin('timing', $event)">
        <span class="grip"><GripIcon /><span class="ov">Roster</span></span>
        <FoldButton k="timing" name="roster" />
        <button aria-label="Hide roster" @click="vis.timing = false">×</button>
      </div>
      <div class="pickers grid2">
        <label class="field"><span class="ov"><span class="key" style="background:var(--s1)"></span>Focus<InfoTip :text="HELP.focus" /></span>
          <select id="focus" :value="focus ?? ''" @change="setFocus(+$event.target.value)">
            <option v-for="racer in racers" :key="racer.slot" :value="racer.slot">{{ racer.name }}</option>
          </select>
        </label>
        <label class="field"><span class="ov"><span class="key" style="background:var(--s2)"></span>Compare<InfoTip :text="HELP.compare" /></span>
          <select id="compare" :value="compare ?? ''" @change="setCompare($event.target.value === '' ? null : +$event.target.value)">
            <option value="">None</option>
            <option v-for="racer in racers" :key="racer.slot" :value="racer.slot">{{ racer.name }}</option>
          </select>
        </label>
      </div>
      <table id="timing">
        <thead>
          <tr>
            <th>P</th><th class="ge">Driver</th><th class="n g">Lap</th>
            <th class="c ge laptime" title="Time into the current lap"><StopwatchIcon /><span class="sr-only">In lap</span></th>
            <th class="n g">{{ speedUnit }}</th>
            <th class="c ge" title="Gear"><ShifterIcon /><span class="sr-only">Gear</span></th>
            <th class="c g ge" :title="`Grip: ${hasDrift ? 'drift angle (the triangle points the way the car slides), then ' : ''}wheel slip, fronts on top, rears below. Faded slip is approximate: only ${recorderName}'s is exact.`">
              <TractionIcon /><span class="sr-only">Grip</span>
            </th>
            <th v-if="hasDamage" class="c g ge" title="Health left, and panel damage seen from above with the front at the top">
              <HealthIcon /><span class="sr-only">Health and damage</span>
            </th>
            <th class="c g ge">
              <span class="pair">
                <button class="hbtn" :class="onLevel(dotsOn)" :title="`${dotsOn === racers.length ? 'Hide' : 'Show'} every racer's dot on the map`"
                        :aria-label="`${dotsOn === racers.length ? 'Hide' : 'Show'} every racer's dot on the map`" @click="toggleAll(hiddenDots, true)"><DotIcon /></button>
                <button class="hbtn" :class="onLevel(linesOn)" :title="`${linesOn === racers.length ? 'Hide' : 'Show'} every racer's line on the map`"
                        :aria-label="`${linesOn === racers.length ? 'Hide' : 'Show'} every racer's line on the map`" @click="toggleAll(hiddenLines, true)"><RouteIcon /></button>
                <button class="hbtn" :class="onLevel(labelsOn)" :title="`${labelsOn === racers.length ? 'Remove every' : 'Show every'} racer's label on the map`"
                        :aria-label="`${labelsOn === racers.length ? 'Remove every' : 'Show every'} racer's label on the map`" @click="toggleAll(labeled, false)"><TagIcon /></button>
              </span>
            </th>
            <th></th>
          </tr>
        </thead>
        <tbody v-if="vis.timing">
          <template v-for="{ racer, sample } in timingRows" :key="racer.slot">
          <tr tabindex="0" title="Focus this driver"
              :class="{ focus: racer.slot === focus, compare: racer.slot === compare }" @click="followRacer(racer.slot)" @keydown.enter="followRacer(racer.slot)"
              @mouseenter="spotlight = racer.slot" @mouseleave="spotlight = null">
            <td class="pos">{{ sample.position }}</td>
            <td class="ge"><div class="driver"><div><div><span v-if="racer.ai" class="font-bold text-green-600" title="AI driver">*</span>{{ racer.name }}</div><div class="car">{{ carTxt(racer.car) }}</div></div></div></td>
            <td class="n g">{{ sample.lap }}</td>
            <td class="n ge laptime">{{ fmtMs(sample.lap_time_ms) }}</td>
            <td class="n g">{{ sample.speed_kmh == null ? '—' : spd(sample.speed_kmh) }}</td>
            <td class="c gear ge">{{ gearTxt(sample.gear) }}</td>
            <td class="c g ge">
              <div class="slipcell">
                <span v-if="hasDrift" class="num drift" title="Drift: how sideways the car is moving"><TriangleIcon v-if="driftArrow(sample)" :right="driftArrow(sample) === '►'" />{{ sample.drift == null ? '—' : `${Math.abs(Math.round(sample.drift))}°` }}</span>
                <span class="wheels" :class="{ approx: slipApprox(racer) }"
                      title="" @mouseenter="showInfo($event, () => slipTip(racer), true)" @mouseleave="info = null"><i v-for="(bg, w) in wheels(sample.slip)" :key="w" :style="{ background: bg }"></i></span>
              </div>
            </td>
            <td v-if="hasDamage" class="g ge">
              <div class="health">
                <span class="num" :style="{ color: healthColor(sample.health) }">{{ sample.health == null ? '—' : `${sample.health}%` }}</span>
                <span v-if="sample.damage" class="panels" title="" @mouseenter="showInfo($event, () => damageTip(racer), true)" @mouseleave="info = null" :style="panelColors(sample.damage)"></span>
              </div>
            </td>
            <td class="c g ge" @click.stop>
              <span class="pair">
                <button class="tog" :class="{ on: !hiddenDots.has(racer.slot) }" :aria-pressed="!hiddenDots.has(racer.slot)" :aria-label="`Show ${racer.name}'s dot on the map`"
                        :title="`${hiddenDots.has(racer.slot) ? 'Show' : 'Hide'} ${racer.name}'s dot on the map`" @click="flip(hiddenDots, racer.slot)"><DotIcon :size="18" /></button>
                <button class="tog" :class="{ on: !hiddenLines.has(racer.slot) }" :aria-pressed="!hiddenLines.has(racer.slot)" :aria-label="`Show ${racer.name}'s line on the map`"
                        :title="`${hiddenLines.has(racer.slot) ? 'Show' : 'Hide'} ${racer.name}'s line on the map`" @click="flip(hiddenLines, racer.slot)"><RouteIcon :size="18" /></button>
                <button class="tog" :class="{ on: labeled.has(racer.slot), muted: hiddenDots.has(racer.slot) }" :aria-pressed="labeled.has(racer.slot)" :aria-label="`Label ${racer.name} on the map`"
                        :title="hiddenDots.has(racer.slot) ? `${racer.name}'s dot is hidden, so their label is too` : `${labeled.has(racer.slot) ? 'Remove' : 'Show'} ${racer.name}'s label on the map`" @click="flip(labeled, racer.slot)"><TagIcon :size="18" /></button>
              </span>
            </td>
            <td class="c" @click.stop>
              <button v-if="roster[racer.slot]" class="caret" :class="{ open: expanded.has(racer.slot) }" :aria-expanded="expanded.has(racer.slot)"
                      :aria-label="`Show ${racer.name}'s class, tuning, assists and parts`" :title="`${racer.name}'s setup`" @click="flip(expanded, racer.slot)">
                <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1.5 1.5l4.5 4.5 4.5-4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
              </button>
            </td>
          </tr>
          <tr v-if="expanded.has(racer.slot) && roster[racer.slot]" class="setup">
            <td></td>
            <td :colspan="hasDamage ? 9 : 8">
              <dl>
                <div><dt>Class</dt>
                  <dd><template v-if="roster[racer.slot].class"><b :style="{ color: classLetterColor(classOf(racer)[0]) }">{{ classOf(racer)[0] }}</b> {{ classOf(racer)[1] }}</template><template v-else>—</template></dd></div>
                <div><dt>Tuning</dt><dd>{{ tuneTxt(roster[racer.slot].tuning) }}</dd></div>
                <div><dt>Assists</dt><dd>{{ formatAssists(roster[racer.slot].assists) }}</dd></div>
                <div><dt>Parts</dt><dd><PartsBadge :parts="roster[racer.slot].parts" /></dd></div>
              </dl>
            </td>
          </tr>
          </template>
        </tbody>
      </table>
      <p class="note fitnote">Click a driver to follow them. The map buttons show their dot, their line and their name tag on the map.</p>
    </section>

    <section id="pOptions" ref="optionsEl" class="glass float" :class="{ off: !vis.options, dragging: dragging === 'options', folded: folded.has('options') }"
             :style="panelStyle('options')" aria-label="View options">
      <div class="ph" title="Drag to move · double-click to put back" @pointerdown="startDrag('options', $event)" @dblclick="unpin('options', $event)">
        <span class="grip"><GripIcon /><span class="ov">View options</span></span>
        <FoldButton k="options" name="view options" />
        <button aria-label="Hide view options" @click="vis.options = false">×</button>
      </div>
      <div class="stack">
        <div class="legend">
          <span class="ov">Display Mode<InfoTip :text="HELP.scene" /></span>
          <div id="scene" class="grid2" role="group" aria-label="Display mode">
            <button v-for="[v, l] in SCENES" :key="v" :class="{ on: shownScene === v }" :disabled="v === 'cars' && !hasCars"
                    :title="v === 'cars' ? noCars : ''" @click="scene = v">{{ l }}</button>
          </div>
        </div>
        <div class="legend">
          <span class="ov">Units<InfoTip :text="HELP.units" /></span>
          <div id="units" class="grid2" role="group" aria-label="Units">
            <button v-for="[v, l] in UNITS" :key="v" :class="{ on: units === v }" @click="units = v">{{ l }}</button>
          </div>
        </div>
        <div class="legend">
          <span class="ov">View</span>
          <div class="field"><span class="ov">Camera<InfoTip :text="HELP.camera" /></span>
            <div id="cammode" class="grid3" role="group" aria-label="Camera mode">
              <button v-for="[v, l] in CAMERAS" :key="v" :class="{ on: camMode === v }" @click="setCamera(v)">{{ l }}</button>
            </div>
          </div>
          <div class="field"><span class="ov">Elevation<InfoTip :text="HELP.elevation" /></span>
            <div id="heights" class="grid3" role="group" aria-label="Elevation exaggeration">
              <button v-for="[v, l] in ELEVATIONS" :key="v" :class="{ on: elevation === v, mult: v !== 1 }" @click="elevation = v">{{ l }}</button>
            </div>
          </div>
          <div class="field"><span class="ov">Zoom<InfoTip :text="HELP.zoom" /></span>
            <div class="grid3">
              <button id="zin" aria-label="Zoom in" @click="map.zoomBy(1.3)">+</button>
              <button id="zout" aria-label="Zoom out" @click="map.zoomBy(1 / 1.3)">−</button>
              <button id="zreset" aria-label="Reset view" @click="map.reset()">Reset</button>
            </div>
          </div>
        </div>
        <div v-if="shownScene === 'path'" class="legend">
          <span class="ov">Lines<InfoTip :text="HELP.lines" /></span>
          <div class="field"><span class="ov">Color lines by<InfoTip :text="HELP.trace" /></span>
            <div id="tracemode" class="grid3" role="group" aria-label="Color lines by">
              <button v-for="[v, l] in TRACES" :key="v" :class="{ on: traceMode === v }" @click="traceMode = v">{{ l }}</button>
            </div>
          </div>
          <div v-for="o in PATH_OPTS" :key="o.key" class="field"><span class="ov">{{ o.label }}<InfoTip :text="HELP[o.key]" /></span>
            <div :id="o.id" class="grid2" role="group" :aria-label="o.label">
              <button v-for="[v, l] in o.choices" :key="l" :class="{ on: paths[o.key] === v }" @click="paths[o.key] = v">{{ l }}</button>
            </div>
          </div>
        </div>
        <div v-if="shownScene === 'path'" class="legend">
          <span class="ov">Line Appearance</span>
          <label class="field" for="tracemax">
            <span class="ov">Darkest color at · <b class="fg">{{ scaleLabel }}</b><InfoTip :text="HELP.scale" /></span>
            <input id="tracemax" v-model.number="scaleMax[traceMode]" type="range" v-bind="scaleRange"
                   :aria-label="`${TRACE_NAME[traceMode]} shown at full color`"
                   :style="fill(scaleMax[traceMode], scaleRange.min, scaleRange.max)">
          </label>
          <div id="maplegend" class="stack">
            <span class="ov">Lines colored by {{ traceMode }} value</span>
            <div v-for="row in legendRows" :key="row.slot" class="lrow">
              <div class="who"><span class="key" :style="{ background: `var(${row.color})` }"></span><span>{{ row.name }}</span></div>
              <span class="ramp" :class="{ two: row.color === '--s2' }"></span>
              <div class="ends"><span>{{ traceMode === 'slip' ? 'Grip' : traceMode === 'drift' ? 'Straight' : `0 ${speedUnit}` }}</span><span>{{ scaleEnd }}</span></div>
            </div>
            <div class="foot">{{ legendFoot }}{{ elevation !== 1 ? ` Elevation is shown ${elevation}× real.` : '' }}</div>
          </div>
        </div>
      </div>
    </section>

    <section id="pHelp" ref="helpEl" class="glass float" :class="{ off: !vis.help, dragging: dragging === 'help', folded: folded.has('help') }"
             :style="panelStyle('help')" aria-label="Help">
      <div class="ph" title="Drag to move · double-click to put back" @pointerdown="startDrag('help', $event)" @dblclick="unpin('help', $event)">
        <span class="grip"><GripIcon /><span class="ov">Help</span></span>
        <FoldButton k="help" name="help" />
        <button aria-label="Hide help" @click="vis.help = false">×</button>
      </div>
      <div class="legend">
      <span class="ov">Controls</span>
      <dl v-if="isTouch" class="help">
        <dt>Drag</dt><dd>Rotate</dd>
        <dt>Two-finger drag</dt><dd>Pan</dd>
        <dt>Pinch</dt><dd>Zoom</dd>
        <dt>Tap a line</dt><dd>That moment's details</dd>
        <dt>Double-tap</dt><dd>Play / pause</dd>
        <dt>Double-tap left / right</dt><dd>Back / forward 5 s</dd>
      </dl>
      <dl v-else class="help">
        <dt>Drag</dt><dd>Rotate</dd>
        <dt>Shift-drag</dt><dd>Pan</dd>
        <dt>Scroll</dt><dd>Zoom</dd>
        <dt>Hover a line or a car</dt><dd>That moment's details</dd>
        <dt>Double-click a line</dt><dd>Jump to that moment</dd>
        <dt>Space</dt><dd>Play / pause</dd>
        <dt class="arrows" aria-label="Left / Right arrow keys"><ArrowIcon /> / <ArrowIcon right /></dt><dd>Back / forward 5 s</dd>
        <dt>0 – 9</dt><dd>Jump to 0% – 90%</dd>
        <dt>Q / E</dt><dd>Previous / next driver</dd>
        <dt>Double-click</dt><dd>A panel's title puts it back</dd>
      </dl>
      </div>
    </section>

    <section id="pLaps" ref="lapsEl" class="glass float" :class="{ off: !vis.laps, dragging: dragging === 'laps', folded: folded.has('laps') }"
             :style="panelStyle('laps')" aria-label="Final results">
      <div class="ph" title="Drag to move · double-click to put back" @pointerdown="startDrag('laps', $event)" @dblclick="unpin('laps', $event)">
        <span class="grip"><GripIcon /><span class="ov">Final results</span></span>
        <FoldButton k="laps" name="final results" />
        <button aria-label="Hide final results" @click="vis.laps = false">×</button>
      </div>
      <div class="lapscroll">
        <table id="laps">
          <thead><tr><th>Driver</th><th v-for="k in lapSheet.n" :key="k" class="n">L{{ k }}</th><th class="n">Best</th><th class="n">Pos</th></tr></thead>
          <tbody>
            <tr v-for="(racer, i) in racers" :key="racer.slot">
              <td class="clip" :title="racer.name">{{ racer.name }}</td>
              <td v-for="k in lapSheet.n" :key="k" class="n" :class="{ fastest: racer.laps[k - 1] === lapSheet.fastest }">{{ fmtLap(racer.laps[k - 1]) }}</td>
              <td class="n" :class="lapSheet.best(racer) === lapSheet.fastest ? 'fastest' : 'best'">{{ fmtLap(lapSheet.best(racer)) }}</td>
              <td class="n pos">{{ roster[racer.slot]?.position ?? i + 1 }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- full-screen map (compact): just play/pause and the way back to the controls -->
    <div v-if="immersive" class="immctl">
      <button type="button" class="playfab" :aria-label="playing ? 'Pause' : 'Play'" @click="togglePlay"><PlayIcon :playing="playing" /></button>
      <button type="button" class="cbtn exitfab" aria-label="Show the controls" title="Show the controls" @click="immersive = false">
        <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
    </div>

    <section id="pBottom" ref="bottomEl" class="glass" aria-label="Playback and charts">
      <div class="row">
        <button id="play" :aria-label="playing ? 'Pause' : 'Play'" :title="`${playing ? 'Pause' : 'Play'} (Space)`" @click="togglePlay">
          <PlayIcon :playing="playing" :size="compact ? 18 : 20" />
        </button>
        <span id="clock" class="num">{{ fmtT(t) }}</span>
        <div class="scrub" @pointerdown="scrubFrom">
          <div class="strack">
            <div id="sfill" class="sfill" :style="{ width: `${(t / end) * 100}%` }"></div>
            <div id="sticks"><i v-for="c in lapTicks" :key="c.lap" :style="{ left: pct(c.start) }"></i></div>
          </div>
          <input id="scrub" v-model.number="t" type="range" min="0" :max="end" step="0.05" aria-label="Race time">
          <div id="slabels" class="slabels ov">
            <span style="left:0">Start</span>
            <span v-for="c in lapTicks" :key="c.lap" :style="{ left: pct(c.start) }">L{{ c.lap }}</span>
            <span style="left:100%">Finish</span>
          </div>
        </div>
        <span v-if="race" id="duration" class="num muted">{{ fmtT(race.end) }}</span>
        <select id="speeds" v-model.number="speed" aria-label="Playback speed" title="Playback speed (1× is real time)">
          <option v-for="s in SPEEDS" :key="s" :value="s">{{ s }}×</option>
        </select>
      </div>
      <div v-if="vis.charts" id="chartsWrap">
        <!-- chart shift: desktop only (a phone's charts stay unshifted) -->
        <div v-if="!compact && shownCharts.length" class="row" style="margin-top:10px">
          <label class="row" for="shift"><span class="ov faint"><span class="key" style="background:var(--s2)"></span>Chart shift</span>
            <input id="shift" :value="shift" type="range" :min="-shiftLimit" :max="shiftLimit" step="0.1" style="width:180px"
                   :style="fill(shift, -shiftLimit, shiftLimit, true)" @input="setShift(+$event.target.value)">
            <b id="shiftval" class="num" style="min-width:7ch">{{ shift > 0 ? '+' : '' }}{{ shift.toFixed(1) }} s</b>
          </label>
          <button id="matchlap" :title="matchTitle" @click="matchLapStart">Match lap start</button>
          <button id="shift0" @click="setShift(0)">Reset</button>
          <span class="note" style="margin-left:auto">Hover for values · click or drag to scrub</span>
        </div>
        <div class="charts">
          <!-- every plot is the same height (66 px, 54 on a phone); the bottom one is 14 px taller, for the time labels -->
          <template v-for="(c, k) in shownCharts" :key="c.id">
            <span class="ov chartname">
              <button class="hbtn chartx" :title="`Remove the ${c.name} chart`" :aria-label="`Remove the ${c.name} chart`" @click="removeChart(c.id)">×</button>{{ c.name }}
            </span>
            <ReplayChart v-if="race" :id="`${c.id}chart`" :race="race" :series="chartSeries" :value="c.value" :format="c.format" :max="c.max"
                         :percent="c.percent" :height="(compact ? 54 : 66) + (k === shownCharts.length - 1 ? 14 : 0)"
                         :time-axis="k === shownCharts.length - 1" :t="t" :mark-t="hover?.tt ?? null" :label="`${c.name} over race time`"
                         @seek="seek" @hover="chartT = $event" />
            <div v-else></div>
          </template>
        </div>
        <div v-if="addableCharts.length" class="row addchart">
          <button id="addchart" :aria-expanded="addingChart" @click="addingChart = !addingChart">+ Add chart</button>
          <template v-if="addingChart">
            <button v-for="c in addableCharts" :key="c.id" @click="addChart(c.id)">{{ c.name }}</button>
          </template>
          <span v-if="!shownCharts.length && !addingChart" class="note">Plot a reading over the whole race for the focus and compare racers</span>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, reactive, shallowRef, computed, watch, watchEffect, nextTick, onMounted, onBeforeUnmount, h } from 'vue'
import ReplayChart from '../components/ReplayChart.vue'
import PartsBadge from '../components/PartsBadge.vue'
import { classLetterColor } from '../utils/piInfo.js'
import { formatAssists } from '../utils/assistsFormat.js'
import { useRoute, useRouter } from 'vue-router'
import { loadCarModels } from '../utils/replay/carShapes.js'
import { roadFromRoute, terrainFromStored, at, lapCrossings, lapStart, maxSlip, driftOf, fmtDrift, driftArrow, fmtT, fmtT2, fmtMs, gearTxt, carTxt, clamp } from '../utils/raceReplay.js'
import { getReplayRace } from '../services/raceService.js'
import { createReplayMap } from '../utils/replayMap.js'
import { prefsStore } from '../stores/prefsStore.js'
import { formatMsToTime } from '../utils/timeFormat.js'

// Final results: lap times to the millisecond (the live clocks stay at tenths)
const fmtLap = ms => (ms > 0 ? formatMsToTime(ms) : '—')

// the ⋮⋮ grip on a panel's title bar
const GripIcon = () => h('svg', { width: 10, height: 14, viewBox: '0 0 10 14', 'aria-hidden': 'true' },
  h('g', { fill: 'currentColor' }, [2, 7, 12].flatMap(cy => [2, 8].map(cx => h('circle', { cx, cy, r: 1.5 })))))

// a solid triangle for the roster's drift: which way the car slides (drawn, so it centers on the number)
const TriangleIcon = ({ right }) => h('svg', { width: 9, height: 10, viewBox: '0 0 9 10', 'aria-hidden': 'true', style: right ? null : 'transform: scaleX(-1)' },
  h('path', { d: 'M1 1l7 4-7 4z', fill: 'currentColor', stroke: 'currentColor', 'stroke-width': 1, 'stroke-linejoin': 'round' }))
TriangleIcon.props = { right: Boolean }

// a bold arrow for the Controls list (the font's ← → are hairline-thin)
const ArrowIcon = ({ right }) => h('svg', { width: 18, height: 14, viewBox: '0 0 18 14', 'aria-hidden': 'true', style: right ? null : 'transform: scaleX(-1)' },
  h('path', { d: 'M2 7h13M10 2l5 5-5 5', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
ArrowIcon.props = { right: Boolean }   // Boolean, so a bare `right` attribute counts as true

// Live timing header icons, 22 px in the header's text color
const headerIcon = children => h('svg', { width: 22, height: 22, viewBox: '0 0 16 16', 'aria-hidden': 'true', class: 'hicon' }, children)
const StopwatchIcon = () => headerIcon(h('g', { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, [
  h('circle', { cx: 8, cy: 9.5, r: 5.25 }),
  h('path', { d: 'M6.5 1.75h3M8 1.75v2.5M8 9.5V6.75M12.25 4.75l1-1' }),
]))
// a five-speed H pattern: three gates joined across the middle, the right one only going up to 5th; a knob at each gear
const ShifterIcon = () => headerIcon([
  h('path', { d: 'M3 3v10M8 3v10M13 3v5M3 8h10', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }),
  ...[[3, 3], [3, 13], [8, 3], [8, 13], [13, 3]].map(([cx, cy]) => h('circle', { cx, cy, r: 1.6, fill: 'currentColor' })),
])
// the dashboard traction symbol: a car from the front (headlights cut out) over two wavy skid marks
// drawn in y 2.6-13.3, then centered and scaled to fill the box like the other icons
const TractionIcon = () => headerIcon(h('g', { transform: 'translate(8 8) scale(1.2) translate(-8 -7.95)' }, [
  h('path', {
    'fill-rule': 'evenodd', fill: 'currentColor',
    d: 'M5.4 2.6h5.2l1.5 3.2h1.1v1.1h-.6v2.7H3.4V6.9h-.6V5.8h1.1z' + 'M6 3.6h4l1 2.2H5z' +
       'M4.3 7.2h1.8v.9H4.3zM9.9 7.2h1.8v.9H9.9z',
  }),
  h('path', {
    d: 'M5.2 10.6c-1.7.8 1.1 1.5-.9 2.7M10.8 10.6c1.7.8-1.1 1.5.9 2.7',
    fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round',
  }),
]))
// play / pause: the playback bar, the full-screen play button and the double-tap flash
const PlayIcon = ({ playing, size = 18 }) => h('svg', { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, playing
  ? [h('rect', { x: 3.5, y: 2.5, width: 3, height: 11, rx: 0.6, fill: 'currentColor' }), h('rect', { x: 9.5, y: 2.5, width: 3, height: 11, rx: 0.6, fill: 'currentColor' })]
  : h('path', { d: 'M4.5 2.6v10.8a.6.6 0 0 0 .9.5l8.4-5.4a.6.6 0 0 0 0-1L5.4 2.1a.6.6 0 0 0-.9.5z', fill: 'currentColor' }))
PlayIcon.props = { playing: Boolean, size: Number }

// the Live timing map toggles: a car dot (a solid disc in a ring) for the dot, a route (an open start dot, a winding path, a solid end dot) for the line, a name tag for the label
const RouteIcon = ({ size = 22 }) => h('svg', { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': 'true', class: 'hicon' }, [
  h('path', { d: 'M5.3 4H10a2 2 0 0 1 0 4H6a2 2 0 0 0 0 4h5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
  h('circle', { cx: 3.4, cy: 4, r: 1.6, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }),
  h('circle', { cx: 12.5, cy: 12, r: 2.2, fill: 'currentColor' }),
])
RouteIcon.props = { size: Number }
const DotIcon = ({ size = 22 }) => h('svg', { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': 'true', class: 'hicon' }, [
  h('circle', { cx: 8, cy: 8, r: 6, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }),
  h('circle', { cx: 8, cy: 8, r: 3.6, fill: 'currentColor' }),
])
DotIcon.props = { size: Number }
const TagIcon = ({ size = 22 }) => h('svg', { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': 'true', class: 'hicon' }, h('path', {
  'fill-rule': 'evenodd', fill: 'currentColor',
  d: 'M2 3.2C2 2.5 2.5 2 3.2 2h4.4c.3 0 .6.1.8.4l5.2 5.2c.5.5.5 1.2 0 1.7l-4.3 4.3c-.5.5-1.2.5-1.7 0L2.4 8.4c-.3-.2-.4-.5-.4-.8zM5.5 6.6a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2z',
}))
TagIcon.props = { size: Number }

// a filled heart with a plus cut out of its middle
const HealthIcon = () => headerIcon(h('path', {
  'fill-rule': 'evenodd', fill: 'currentColor',
  d: 'M8 14.25S1.75 10.4 1.75 5.9A3.4 3.4 0 0 1 8 4a3.4 3.4 0 0 1 6.25 1.9C14.25 10.4 8 14.25 8 14.25z' +
     'M7.2 5.9h1.6v1.8h1.8v1.6H8.8v1.8H7.2V9.3H5.4V7.7h1.8z',
}))

// Map options' (i) icons: one shared tooltip on the page, since the scrolling panel would clip one drawn inside it
const info = ref(null)
// text: HTML, or a function returning it (re-run on every render, for live readings); fit: size to the content, not 256px
function showInfo(e, text, fit = false) {
  const b = e.currentTarget.getBoundingClientRect(), box = root.value.getBoundingClientRect()
  const left = clamp(b.left - box.left + b.width / 2, 136, box.width - 136)   // keep the 256px card on screen
  info.value = { text, fit, style: { left: `${left}px`, top: `${b.bottom - box.top + 6}px` } }
}
const InfoTip = ({ text }) => h('button', {
  type: 'button', class: 'info', 'aria-label': text.replace(/<[^>]+>/g, ''),
  onMouseenter: e => showInfo(e, text), onFocus: e => showInfo(e, text),
  onMouseleave: () => { info.value = null }, onBlur: () => { info.value = null },
  onClick: e => e.preventDefault(),   // inside a <label>, so a click would otherwise open its dropdown
}, h('svg', { width: 13, height: 13, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, [
  h('circle', { cx: 8, cy: 8, r: 7, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }),
  h('circle', { cx: 8, cy: 4.75, r: 1, fill: 'currentColor' }),
  h('path', { d: 'M8 7v5', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
]))
InfoTip.props = ['text']

const SHOW = [
  { key: 'timing', id: 'vTiming', label: 'Roster' },     // (keys stay as they were: they name each viewer's saved layout)
  { key: 'charts', id: 'vCharts', label: 'Charts' },
  { key: 'options', id: 'vOptions', label: 'View options' },
  { key: 'laps', id: 'vLaps', label: 'Final results' },
  { key: 'help', id: 'vHelp', label: 'Help' },
]
const CAMERAS = [['free', 'Free'], ['follow', 'Follow'], ['chase', 'Chase']]
const TRACES = [['slip', 'Slip'], ['drift', 'Drift'], ['speed', 'Speed']]
const TRACE_NAME = Object.fromEntries(TRACES)
const ELEVATIONS = [[1, 'Real'], [2, '2×'], [3, '3×']]
const SCENES = [['cars', 'Cars'], ['path', 'Path']]
const SHOW_HIDE = [[true, 'Show'], [false, 'Hide']], ON_OFF = [[true, 'On'], [false, 'Off']]
const PATH_OPTS = [
  { key: 'inactive', id: 'inactivepaths', label: 'Inactive racer paths', choices: SHOW_HIDE },
  { key: 'allLaps', id: 'alllaps', label: 'Show all laps', choices: ON_OFF },
  { key: 'highlightAll', id: 'highlightall', label: 'Color all laps', choices: ON_OFF },
]
const SPEEDS = [0.25, 0.5, 1, 4, 10]
const speedOf = sample => sample.speed_kmh
const UNITS = [['metric', 'Metric'], ['imperial', 'Imperial']]
const fmtPct = v => `${Math.round(v * 100)}%`

// per-viewer conveniences only (open panels, positions, opacity); fine if storage is unavailable
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem('replay.' + key); return v == null ? fallback : JSON.parse(v) } catch { return fallback }
  },
  set(key, value) {
    try { localStorage.setItem('replay.' + key, JSON.stringify(value)) } catch { /* ignore */ }
  },
}

// ---------------------------------------------------------------- state
const race = shallowRef(null)   // buildRace() output; shallow: thousands of samples don't need to be reactive
const loadMsg = ref('No race loaded'), loadError = ref('')
// the map couldn't start (no WebGL): shown over any load message, since no replay can be drawn on this browser
const mapError = ref('')
const NO_3D_GRAPHICS = "Your browser couldn't start 3D graphics (WebGL), which the replay map needs. Turn on " +
  "hardware acceleration in your browser's settings and fully restart the browser; if that doesn't help, update " +
  'your graphics driver or try another browser.'
const t = ref(0), playing = ref(false), speed = ref(1)
const focus = ref(null), compare = ref(null)   // slots
const spotlight = ref(null)   // slot of the roster row under the pointer: its dot is drawn bigger
const traceMode = ref('slip')
// which paths the map draws besides the focus/compare racers' current laps:
// inactive = everyone else's whole path in gray (which also outlines the track),
// allLaps = focus/compare's other laps in gray, highlightAll = focus/compare's every lap in color
const paths = reactive({ inactive: true, allLaps: false, highlightAll: false })
const roster = shallowRef([])   // the race row's results_roster, index = slot (stored replays only)
const expanded = reactive(new Set())   // Live timing rows opened to show their setup
// "A 450" -> ['A', '450'], the letter colored like everywhere else on the site
const classOf = racer => { const [letter, ...rest] = String(roster.value[racer.slot].class).trim().split(/\s+/); return [letter, rest.join(' ')] }
const tuneTxt = t => { const v = t && [t.suspension, t.gear_ratio, t.differential, t.brake_balance]; return v && !v.some(x => x == null) ? v.join('') : '—' }
// Fixed color scales, never derived from the race, so a color means the same value in every race.
const scaleMax = reactive({ slip: 0.5, drift: 30, speed: 200 })
const elevation = ref(1), camMode = ref('free')
const scene = ref('cars')   // the map shows the cars on the land ('cars'), or the racers' lines and dots on it ('path')
// The cars need each car's recorded angles (replay format 5 on) and the track's land to drive on; an older replay, a
// dropped collector file or a track without a land (a custom one) shows its paths only, whatever the viewer picked.
// noCars: why not, for the Cars button's tooltip; '' when they can show.
const CARS_FROM_VERSION = 5
const noCars = computed(() => (!race.value ? 'No race loaded'
  : (race.value.version ?? 0) < CARS_FROM_VERSION ? 'This replay was recorded with an older version of the plugin, so it can only show paths'
  : !race.value.road || !race.value.terrain ? "This track has no 3D land to drive on, so it can only show paths"
  : ''))
const hasCars = computed(() => !noCars.value)
const shownScene = computed(() => (hasCars.value ? scene.value : 'path'))
const shift = ref(0)              // seconds added to the compare racer's times, on the charts only
const hover = ref(null)           // { ri, tt, x, y }: racer index + exact time under the pointer on the map
const chartT = ref(null)          // race time under the pointer on a chart, marked on the map
// where each charted racer was at that time (the compare racer at their shifted time, as the chart readout shows)
const chartMarks = computed(() => (chartT.value == null ? [] : chartSeries.value
  .map(s => ({ ri: racers.value.indexOf(s.racer), tt: chartT.value - s.off, color: s.color }))
  .filter(m => m.tt >= 0 && m.tt <= end.value)))
const labeled = reactive(new Set()), hiddenLines = reactive(new Set()), hiddenDots = reactive(new Set())   // a hidden dot hides its label too
// which panels are open: a first visit opens just the Roster and View options; after that, each viewer's own last choice
// (saved in their browser below) -- a phone then closes them all, see `compact`
const vis = reactive({ timing: true, charts: false, options: true, laps: false, help: false, ...store.get('panels', {}) })
delete vis.labels   // the old Map labels switch, from an older saved layout: labels are per racer now
const opacity = ref(store.get('opacity', 55))
const units = ref(store.get('units', 'metric'))
watch(units, v => store.set('units', v))
// speeds are stored in km/h; these show them in the viewer's units
const speedUnit = computed(() => (units.value === 'imperial' ? 'mph' : 'km/h'))
const spd = kmh => Math.round(units.value === 'imperial' ? kmh / 1.609344 : kmh)
const fmtSpeed = kmh => `${spd(kmh)} ${speedUnit.value}`
const HELP = computed(() => ({   // fixed HTML (rendered with v-html), <b> marks the option names; computed so the units follow the setting
  focus: 'The racer everything centers on. Their current lap is drawn in <b>red</b>, and the <b>Follow</b> and <b>Chase</b> cameras track their car.',
  compare: "A second racer to measure against. Their current lap is drawn in <b>gray</b> under the focus racer's, and both show in the charts.",
  scene: '<b>Cars:</b> the racers as 3D cars on the track, jumps and rolls and all.\n<b>Path:</b> their lines and dots, colored by slip or speed.',
  units: 'Show speeds in <b>km/h</b> (Metric) or <b>mph</b> (Imperial).',
  lines: 'How the racers\' lines are drawn in Path mode: what colors them, and which racers and laps are shown.',
  camera: '<b>Free:</b> move the view yourself.\n<b>Follow:</b> keep the focus car centered.\n<b>Chase:</b> sit behind the focus car and turn with it.',
  trace: 'Shade the focus and compare lines by <b>wheel slip</b> (how much the tires are sliding), by <b>drift</b> (how ' +
    `sideways the car is moving, in degrees) or by <b>speed</b> (${speedUnit.value}).`,
  inactive: "<b>Show</b> the whole path of every racer other than the focus and compare racers in gray, which also outlines the track. <b>Hide</b> to leave them out.",
  allLaps: "<b>On:</b> show every lap of the focus and compare racers; laps other than their current one are gray.\n<b>Off:</b> only their current lap.",
  highlightAll: '<b>On:</b> color every lap of the focus and compare racers, not just their current lap.',
  elevation: 'Exaggerate hills and dips so height changes are easier to see. <b>Real</b> is true to scale.',
  zoom: 'Zoom the map in or out. <b>Reset</b> puts the camera back to the starting view.',
  scale: 'The slip, drift or speed at which a line reaches its <b>strongest color</b>. Lower it to make small differences stand out.',
}))
watch(vis, () => store.set('panels', { ...vis }))
watch(opacity, v => store.set('opacity', v))

const root = ref(null), canvas = ref(null), bar = ref(null), bottomEl = ref(null)
const timingEl = ref(null), optionsEl = ref(null), lapsEl = ref(null), helpEl = ref(null)
const panelEls = { timing: timingEl, options: optionsEl, laps: lapsEl, help: helpEl }
const fitH = ref(600), barH = ref(60), botH = ref(220)

// ---------------------------------------------------------------- compact layout (phones) and touch
// A short or narrow window (a phone either way round) gets a slim header (the race facts as a subtitle), a slimmer
// playback bar, an icon rail down the right edge whose icons open the panels as drawers beside it one at a time, and a
// full-screen map mode. Desktop-size windows never match, so they keep the floating layout.
const compactQuery = window.matchMedia('(max-height: 520px), (max-width: 700px)')
const compact = ref(compactQuery.matches)
const onCompactChange = e => { compact.value = e.matches }
// a touchscreen-first device: the Controls list shows the map's gestures instead of mouse and keys
const isTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches
const immersive = ref(false)
const PANELS = Object.keys(panelEls)
// one drawer at a time: opening one closes the others
watch(() => PANELS.map(k => vis[k]), (now, was) => {
  if (!compact.value) return
  const opened = PANELS.find((k, i) => now[i] && !was?.[i])
  if (opened) PANELS.forEach(k => { if (k !== opened) vis[k] = false })
})
// a phone starts with the map clear: every panel and the charts closed (the rail opens them); and with no chart shift,
// which has no control there
watch(compact, on => {
  immersive.value = false
  if (on) { PANELS.forEach(k => { vis[k] = false }); vis.charts = false; shift.value = 0 }
  nextTick(layout)
}, { immediate: true })
// a short desktop screen (a 1080p monitor gives the page ~950 px) starts with the charts closed, as they'd take a quarter
// of the height; the Charts switch opens them
const SHORT_SCREEN_PX = 1000
if (!compact.value && window.innerHeight < SHORT_SCREEN_PX) vis.charts = false
// desktop: panels folded down to their title bar (the ▾ by the ×), remembered per viewer like their positions
const folded = reactive(new Set(store.get('folded', [])))
watch(() => [...folded], keys => { store.set('folded', keys); nextTick(layout) })
// the ▾ that folds a panel; none on a phone, where panels are drawers
const FoldButton = ({ k, name }) => compact.value ? null : h('button', {
  type: 'button', class: 'fold', 'aria-expanded': String(!folded.has(k)), onClick: () => flip(folded, k),
  'aria-label': `${folded.has(k) ? 'Expand' : 'Collapse'} ${name}`, title: folded.has(k) ? 'Expand' : 'Collapse',
}, h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' },
  h('path', { d: folded.has(k) ? 'M3 9l4-4 4 4' : 'M3 5l4 4 4-4', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })))
FoldButton.props = ['k', 'name']
// the rail's icons, one per panel switch (same keys as SHOW), drawn in 16 px line art
const RAIL_ICONS = {
  timing: 'M2 4h1M5 4h9M2 8h1M5 8h9M2 12h1M5 12h9',   // a list
  charts: 'M2 12l3.5-4 3 2.5L13 4',                    // a line chart
  options: 'M2 5h12M2 11h12M5 3.5v3M11 9.5v3',         // two sliders
  laps: 'M4 14V2M4 2.5h8l-2 3 2 3H4',                  // a flag
  help: 'M6 6a2 2 0 1 1 3 1.7c-.7.4-1 .9-1 1.8M8 12.2v.3',   // a question mark
}
const RailIcon = ({ k }) => h('svg', { width: 20, height: 20, viewBox: '0 0 16 16', 'aria-hidden': 'true' },
  h('path', { d: RAIL_ICONS[k], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
RailIcon.props = ['k']
// a double-tap on the map: the middle plays / pauses, the sides skip 5 s; each flashes what it did (skips add up)
const tapFx = ref(null)   // { side, secs, playing, n }; n restarts the flash on every tap
let tapFxTimer = null
function onDoubleTap(zone) {
  const n = (tapFx.value?.n ?? 0) + 1
  if (zone === 'middle') {
    togglePlay()
    tapFx.value = { side: zone, playing: playing.value, n }   // shows what it just did: ▶ when it started playing
  } else {
    skip(zone === 'left' ? -5 : 5)
    const again = tapFx.value?.side === zone
    tapFx.value = { side: zone, secs: (again ? tapFx.value.secs : 0) + 5, n }
  }
  clearTimeout(tapFxTimer)
  tapFxTimer = setTimeout(() => { tapFx.value = null }, 750)
}
// a tap on the map: a line shows its moment; otherwise it closes an open card, or else (compact) toggles full screen
// a double-click on a line (desktop only): the replay jumps to that moment (and so that lap)
function onLineJump(hit) {
  t.value = clamp(hit.tt, 0, end.value)
  onHover(null)
}
function onMapTap(hit, x, y) {
  if (hit) onHover(hit, x, y)
  else if (hover.value) onHover(null)
  else if (compact.value) immersive.value = !immersive.value
}

const racers = computed(() => race.value?.racers ?? [])
const end = computed(() => race.value?.end ?? 1)
const bySlot = slot => racers.value.find(racer => racer.slot === slot)
const pct = s => `${clamp(s / end.value, 0, 1) * 100}%`

const rootStyle = computed(() => ({ height: `${fitH.value}px`, '--barH': `${barH.value}px`, '--botH': `${botH.value}px`, '--op': opacity.value / 100 }))

// slider fill (see the input[type=range] CSS): --a..--b is the filled stretch, as fractions of the track.
// Centered sliders fill from the middle to the handle, so the direction reads at a glance.
function fill(value, min, max, centered = false) {
  const f = (value - min) / ((max - min) || 1)
  return centered ? { '--a': Math.min(0.5, f), '--b': Math.max(0.5, f), '--inset': 1 } : { '--a': 0, '--b': f, '--inset': 0 }
}

// grip squares (FL FR / RL RR), colored on the slip scale
const wheels = slip => (slip || [null, null, null, null]).map(s =>
  s == null ? 'transparent' : `color-mix(in srgb, var(--ramp-hi) ${Math.round(Math.min(1, Math.abs(s) / scaleMax.slip) * 100)}%, var(--ramp-lo))`)
// roster hover cards (HTML for the shared tooltip): a Left / Right grid laid out like the car seen from above, read live
// so the numbers keep up while the replay plays
const tipGrid = (head, rows) => `<div class="tiphead">${head}</div><div class="tipgrid"><span></span><b>Left</b><b>Right</b>` +
  rows.map(([name, l, r]) => `<b>${name}</b>` + (r === undefined ? `<span class="both">${l}</span>` : `<span>${l}</span><span>${r}</span>`)).join('') + '</div>'
const slipPct = v => (v == null ? '—' : fmtPct(Math.abs(v)))
function slipTip(racer) {
  const s = at(race.value, racer, t.value)?.slip
  if (!s) return 'No slip recorded here'
  return tipGrid('Wheel slip', [['Front', slipPct(s[0]), slipPct(s[1])], ['Rear', slipPct(s[2]), slipPct(s[3])]]) +
    (slipApprox(racer) ? `<div class="tipnote">${APPROX_TITLE}</div>` : '')
}

// Panel damage (stored replays v2): sectors by id, 0 intact .. 1 destroyed (keeps counting past 1). The game names 0-6
// front left/right, rear left/right, left/right side, engine; the rest are unnamed. The top-view box shades each side
// like the in-game HUD: front/rear are the worse of their pair.
// The racer whose game recorded the replay (the uploader; slot 0 in a collector file). Only their slip is exact: online,
// a game estimates other humans' tires from what the network sends, so their steady slip reads ~0 and slides read low
// (measured 2026-12-10, two PCs). AI cars run on the recording PC, so theirs is real.
const recorder = ref(null)
const slipApprox = racer => recorder.value != null && racer.slot !== recorder.value && !racer.ai
const recorderName = computed(() => bySlot(recorder.value)?.name ?? 'the player who recorded it')
const APPROX_TITLE = "Approximate: estimated by the recording player's game, so steady slip may read 0 and slides read low"
const hasDrift = computed(() => racers.value.some(racer => racer.rows.some(sample => sample?.drift != null)))
const hasDamage = computed(() => racers.value.some(racer => racer.rows.some(sample => sample?.health != null)))
// like the in-game HUD: white when untouched, steadily redder with damage, full red at destroyed (1)
const dmgColor = v => `color-mix(in srgb, var(--accent) ${Math.round(Math.min(1, Math.max(0, v ?? 0)) * 100)}%, #fff)`
const panelColors = d => ({
  '--front': dmgColor(Math.max(d[0] ?? 0, d[1] ?? 0)), '--rear': dmgColor(Math.max(d[2] ?? 0, d[3] ?? 0)),
  '--left': dmgColor(d[4]), '--right': dmgColor(d[5]),
})
// the health number reddens with damage: text color at 100%, the site's red at 0%
const healthColor = hp => (hp == null ? null : `color-mix(in srgb, var(--accent) ${100 - hp}%, var(--fg))`)
// shown as each sector's health left, like the car's: 100% intact, 0% at the game's "destroyed" point (damage 1,
// where its sector status flips; damage keeps adding up past it, so it's floored at 0)
const sectorHp = v => (v == null ? '—' : `${Math.max(0, 100 - Math.round(v * 100))}%`)
function damageTip(racer) {
  const d = at(race.value, racer, t.value)?.damage
  if (!d) return 'No damage recorded here'
  return tipGrid('Panel health', [
    ['Front', sectorHp(d[0]), sectorHp(d[1])], ['Side', sectorHp(d[4]), sectorHp(d[5])], ['Rear', sectorHp(d[2]), sectorHp(d[3])],
    ['Engine', sectorHp(d[6])], ...d.slice(7).map((v, i) => [`Sector ${i + 8}`, sectorHp(v)]),
  ])
}

// ---------------------------------------------------------------- loading
// A race read and built off the main thread (utils/raceWorker.js): message is what the worker takes.
function buildInWorker(message) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../utils/raceWorker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.error) reject(new Error(data.error))
      else resolve(data.race)
    }
    worker.onerror = event => {
      worker.terminate()
      reject(new Error(event.message || 'the replay reader failed'))
    }
    worker.postMessage(message)
  })
}
// Only the latest open counts: each takes a number when it starts (++openCount), and a slower earlier one (another
// race picked meanwhile) is dropped when it lands.
let openCount = 0
// Shows a built race: with the track's road, land and palette added, and, when it can show cars (replay format 5+),
// their models fetched first (a car without one, or if fetching fails, is drawn as a box).
async function load(opening, built, { road = null, terrain = null, palette = null }, label, focusSlot = 0, rosterRows = []) {
  Object.assign(built, { road, terrain, palette })
  if (built.version >= 5) await loadCarModels(built.racers.map(racer => racer.car)).catch(err => console.error(err))
  if (opening !== openCount) return
  race.value = built
  roster.value = rosterRows
  expanded.clear()
  t.value = 0
  playing.value = false
  hover.value = null
  // follow the player who recorded it (slot 0 in a collector file) when present, else the winner; nobody compared yet
  focus.value = bySlot(focusSlot) ? focusSlot : racers.value[0].slot
  recorder.value = bySlot(focusSlot) ? focusSlot : null
  compare.value = null
  labeled.clear()
  hiddenLines.clear()
  hiddenDots.clear()
  racersChanged()
  loadMsg.value = label
  loadError.value = ''
  document.title = `${race.value.track} · Race Replay`
  nextTick(layout)
}

async function openFile(file) {
  if (!file) return
  const opening = ++openCount
  try {
    await load(opening, await buildInWorker({ text: await file.text() }), {}, file.name)
  } catch (err) {
    if (opening === openCount) loadError.value = `Couldn't open ${file.name}: ${err.message}`
  }
}

const route = useRoute(), router = useRouter()
// the header's back chevron: the previous page in this tab, like the browser's Back; with none on this site (a shared
// link, a new tab), this race's own page, or home for a dropped file
function goBack() {
  if (window.history.state?.back) router.back()
  else router.push(route.params.raceId ? `/race/${route.params.raceId}` : '/')
}
// /replay/<raceId>: the race row (names, cars, track, and the track's road and land) plus its replay file from R2,
// which the browser un-gzips (it's served with Content-Encoding: gzip). Stored racers are in finishing order, so the
// driver who logged the race is slot place - 1. A track without a road or land (a custom one) has no track drawn.
async function openStored(id) {
  const opening = ++openCount
  loadError.value = ''
  loadMsg.value = 'Loading replay…'
  try {
    const row = await getReplayRace(id)
    if (!row) throw new Error('race not found, or its driver is private')
    if (row.replay?.status !== 'stored') throw new Error('this race has no replay yet')
    const { route: trackRoute, terrain, track } = row.variation ?? {}
    // the worker gets only what fromStored reads off the row (not the track's route and land: those are read here)
    const rowFields = { results_roster: row.results_roster, variation: { name: row.variation?.name, track: { name: track?.name } } }
    const built = await buildInWorker({ url: row.replay.storage_url, row: rowFields })
    await load(opening, built, { road: roadFromRoute(trackRoute), terrain: terrainFromStored(terrain), palette: track?.palette ?? null },
      `${row.driver?.display_name ?? ''} · ${new Date(row.datetime).toLocaleString()}`, Number(row.place) - 1,
      row.results_roster || [])
  } catch (err) {
    if (opening !== openCount) return
    loadMsg.value = ''
    loadError.value = `Couldn't open this replay: ${err.message}`
  }
}
watch(() => route.params.raceId, id => { if (id) openStored(id) }, { immediate: true })

// ---------------------------------------------------------------- racers: focus, compare, timing
function setFocus(slot) {
  if (compare.value === slot) compare.value = null
  focus.value = slot
  racersChanged()
}
function setCompare(slot) {
  compare.value = slot === focus.value ? null : slot
  racersChanged()
}
function followRacer(slot) {
  if (slot === focus.value) return
  if (compare.value === slot) compare.value = focus.value   // swap rather than compare a racer with themselves
  focus.value = slot
  racersChanged()
}
// Q / E: the racer `step` places on from the focus racer in the starting order, which stays the same all race; past
// either end it goes round to the other
const startingOrder = computed(() => {
  const startOf = racer => racer.rows.find(Boolean).position
  return [...racers.value].sort((a, b) => startOf(a) - startOf(b)).map(racer => racer.slot)
})
function focusNext(step) {
  const order = startingOrder.value
  followRacer(order[(order.indexOf(focus.value) + step + order.length) % order.length])
}
function racersChanged() {
  labeled.add(focus.value)   // newly focused/compared racers get a label; untick it in the table
  if (compare.value != null) labeled.add(compare.value)
  shift.value = 0
}

const flip = (set, slot) => { if (set.has(slot)) set.delete(slot); else set.add(slot) }
// Header box: all on -> all off, otherwise all on. hiddenLines is "inverted": a racer is on when NOT in it.
function toggleAll(set, inverted) {
  const allOn = racers.value.every(racer => set.has(racer.slot) !== inverted)
  racers.value.forEach(racer => { if (allOn !== inverted) set.delete(racer.slot); else set.add(racer.slot) })
}
const linesOn = computed(() => racers.value.filter(racer => !hiddenLines.has(racer.slot)).length)
const dotsOn = computed(() => racers.value.filter(racer => !hiddenDots.has(racer.slot)).length)
const labelsOn = computed(() => racers.value.filter(racer => labeled.has(racer.slot)).length)
// the header buttons' look: solid when every racer is on, faded when some are, faint when none are
const onLevel = n => (racers.value.length && n === racers.value.length ? 'all' : n ? 'some' : 'none')

// The Live timing table follows the clock about TABLE_STEP_MS apart while the replay plays, not every frame: it's a
// row of cells per racer, re-rendered each time. Paused, it's always at the clock.
const TABLE_STEP_MS = 100
const tableT = ref(0)
let tableSteppedAt = 0
watch([t, playing], ([now]) => {
  const ms = performance.now()
  if (playing.value && ms - tableSteppedAt < TABLE_STEP_MS) return
  tableSteppedAt = ms
  tableT.value = now
})
const timingRows = computed(() => racers.value
  .map(racer => ({ racer, sample: at(race.value, racer, tableT.value) }))
  .filter(o => o.sample)
  .sort((a, b) => a.sample.position - b.sample.position))

const lapSheet = computed(() => ({
  n: Math.max(0, ...racers.value.map(racer => racer.laps.length)),
  fastest: Math.min(...racers.value.flatMap(racer => racer.laps)),
  best: racer => (racer.laps.length ? Math.min(...racer.laps) : null),
}))
// lap ticks on the scrubber, at the focus racer's lap starts; finishing the last lap starts none
const lapTicks = computed(() => (race.value && bySlot(focus.value)
  ? lapCrossings(race.value, bySlot(focus.value)).filter(c => c.lap <= lapSheet.value.n)
  : []))

// ---------------------------------------------------------------- map options
const scaleRange = computed(() => ({ slip: { min: 0.05, max: 1, step: 0.05 }, drift: { min: 5, max: 90, step: 5 },
  speed: { min: 40, max: 300, step: 10 } })[traceMode.value])
const scaleLabel = computed(() => ({ slip: `${Math.round(scaleMax.slip * 100)}% slip`, drift: `${scaleMax.drift}° drift`,
  speed: fmtSpeed(scaleMax.speed) })[traceMode.value])
const scaleEnd = computed(() => ({ slip: `${Math.round(scaleMax.slip * 100)}%+ slip`, drift: `${scaleMax.drift}°+ drift`,
  speed: `${spd(scaleMax.speed)}+ ${speedUnit.value}` })[traceMode.value])
// replays recorded before the plugin sent drift (format 4) have none: their lines would color as all straight
const noDrift = computed(() => traceMode.value === 'drift' && !!race.value && !hasDrift.value)
const legendRows = computed(() => [[focus.value, '--s1'], [compare.value, '--s2']]
  .map(([slot, color]) => ({ slot, color, name: bySlot(slot)?.name }))
  .filter(row => row.name))
const legendFoot = computed(() => (noDrift.value ? 'This replay was recorded before drift was tracked, so it has none. ' : '')
  + (paths.highlightAll ? 'Every lap of the focus and compare racers is colored.'
  : paths.allLaps ? 'Only the current lap is colored; their other laps are gray.' : "Only each racer's current lap is shown.")
  + (paths.inactive ? " Other racers' paths are gray." : ''))

function setCamera(mode) {
  camMode.value = mode
  map.setMode(mode)
}

// ---------------------------------------------------------------- charts and chart shift
// the charts a viewer can add; drift only for replays that have it (plugin format 4 on)
const CHARTS = computed(() => [
  { id: 'speed', name: 'Speed', value: speedOf, format: fmtSpeed, max: null, percent: false },
  { id: 'slip', name: 'Slip', value: maxSlip, format: fmtPct, max: 1, percent: true },
  ...(hasDrift.value ? [{ id: 'drift', name: 'Drift', value: driftOf, format: v => `${Math.round(v)}°`, max: null, percent: false }] : []),
])
// the viewer's charts, in the order added: none at first, then their own choice (saved in their browser)
const chartIds = ref(store.get('charts', []))
watch(chartIds, v => store.set('charts', v), { deep: true })
const shownCharts = computed(() => chartIds.value.map(id => CHARTS.value.find(c => c.id === id)).filter(Boolean))
const addableCharts = computed(() => CHARTS.value.filter(c => !chartIds.value.includes(c.id)))
const addingChart = ref(false)
function addChart(id) {
  chartIds.value.push(id)
  addingChart.value = false
}
const removeChart = id => { chartIds.value = chartIds.value.filter(x => x !== id) }
const chartSeries = computed(() => [focus.value, compare.value]
  .filter(slot => slot != null && bySlot(slot))
  .map((slot, k) => ({ racer: bySlot(slot), color: k ? '--s2' : '--s1', off: k ? shift.value : 0, width: k ? 1.4 : 2.2 })))
const shiftLimit = computed(() => Math.ceil(end.value / 2))
const setShift = v => { shift.value = clamp(Math.round(v * 10) / 10, -shiftLimit.value, shiftLimit.value) }
const matchTitle = ref('Shift the compare racer so their start of your current lap lines up with yours')
// line the compare racer's start of the focus racer's current lap up with the focus racer's
function matchLapStart() {
  const F = bySlot(focus.value), C = bySlot(compare.value)
  if (!F || !C) return
  const L = at(race.value, F, t.value)?.lap, a = lapStart(race.value, F, L), b = lapStart(race.value, C, L)
  if (a == null || b == null) { matchTitle.value = `${C.name} has no lap ${L} recorded`; return }
  setShift(a - b)
}
const seek = s => { t.value = s }

// ---------------------------------------------------------------- the 3D map
let map = null
let stopDrawing = null
// the free view centers the track between the header and the playback bar (side panels float, so they don't shift it);
// full screen, between the window's edges
function viewArea() {
  const bars = !immersive.value, top = bars ? barH.value : 0, bottom = fitH.value - (bars ? botH.value : 0) - 16, w = root.value.clientWidth
  return { cx: w / 2, cy: (top + bottom) / 2, w, h: Math.max(160, bottom - top) }
}
const view = () => ({
  race: race.value, t: t.value, focus: focus.value, compare: compare.value, spotlight: spotlight.value, traceMode: traceMode.value,
  scaleMax: scaleMax[traceMode.value], hiddenLines, hiddenDots, labeled, hover: hover.value, chartMarks: chartMarks.value,
  inactivePaths: paths.inactive, allLaps: paths.allLaps, highlightAll: paths.highlightAll, elevation: elevation.value, fmtSpeed, slipApprox, area: viewArea(),
  scene: shownScene.value, dark: prefsStore.darkMode, playing: playing.value,
})
const onHover = (hit, x, y) => { hover.value = hit ? { ...hit, x, y } : null }

// the map's hover card, estimated between samples like the lines
const card = computed(() => {
  if (!hover.value || !race.value) return null
  const { ri, tt, x, y } = hover.value, racer = racers.value[ri], sample = at(race.value, racer, tt), w = root.value.clientWidth
  return {
    name: racer.name,
    car: carTxt(racer.car),
    sample,
    rows: [
      ['Race time', fmtT2(tt)],
      ['Lap', sample.lap],
      ['In lap', sample.lap_time_ms > 0 ? fmtT2(sample.lap_time_ms / 1000) : '—'],
      ['Total lap', racer.laps[sample.lap - 1] > 0 ? fmtT2(racer.laps[sample.lap - 1] / 1000) : '—'],   // — for a lap not finished
      ['Speed', fmtSpeed(sample.speed_kmh)],
      ['Gear', gearTxt(sample.gear)],
      ...(sample.drift == null ? [] : [['Drift', fmtDrift(sample)]]),   // none before replay format 4
    ],
    approx: slipApprox(racer),
    style: { left: `${x + 16 + 220 > w ? x - 236 : x + 16}px`, top: `${clamp(y - 20, 8, fitH.value - 200)}px` },
  }
})
// any setting that changes what the map shows drops a hover card from the old view
watch([traceMode, () => scaleMax[traceMode.value], focus, compare, () => ({ ...paths }), () => hiddenLines.size], () => { hover.value = null })
// starting playback drops a hover card too: the lines don't hover while it plays (replayMap), and a dot moves on
watch(playing, on => { if (on) hover.value = null })

// ---------------------------------------------------------------- playback
let lastFrame = null
// jump the replay by s seconds (arrow keys, double-taps on the map's sides)
const skip = s => { t.value = clamp(t.value + s, 0, end.value) }
function togglePlay() {
  if (!race.value) return
  playing.value = !playing.value
  if (playing.value && t.value >= end.value) t.value = 0
  lastFrame = null
  if (playing.value) requestAnimationFrame(tick)
}
function tick(now) {
  if (!playing.value) return
  if (lastFrame != null) t.value += ((now - lastFrame) / 1000) * speed.value
  lastFrame = now
  if (t.value >= end.value) { t.value = end.value; playing.value = false }
  if (playing.value) requestAnimationFrame(tick)
}

// Space plays/pauses, Left / Right skip 5 s, 0-9 jump to 0%-90% of the race (as on YouTube) and Q / E change the focus
// racer, from anywhere: after clicking the timeline or another slider, a button, a checkbox or the map, or picking from
// a dropdown -- whatever has focus would otherwise take the key (a slider steps, a dropdown changes or opens, a button
// or checkbox clicks), so that's canceled (Space on both key down and key up, as a button clicks on Space's key up).
// Only text fields keep the keys, for typing.
const keysAreTheirs = el => el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|number|email|password)$/.test(el.type)))
function onKeydown(e) {
  const plain = race.value && !e.altKey && !e.ctrlKey && !e.metaKey && !keysAreTheirs(document.activeElement)
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && plain) {
    e.preventDefault()
    skip(e.key === 'ArrowRight' ? 5 : -5)
    return
  }
  if (/^[0-9]$/.test(e.key) && plain) {
    e.preventDefault()
    seek(end.value * Number(e.key) / 10)
    return
  }
  if (/^[qe]$/i.test(e.key) && plain) {
    e.preventDefault()
    focusNext(e.key.toLowerCase() === 'e' ? 1 : -1)
    return
  }
  if (e.code !== 'Space' || keysAreTheirs(document.activeElement)) return
  e.preventDefault()
  if (!e.repeat) togglePlay()
}
function onKeyup(e) { if (e.code === 'Space' && !keysAreTheirs(document.activeElement)) e.preventDefault() }

// A press anywhere on the timeline jumps there and drags from it -- the slider itself does that over its own strip,
// this covers the rest (the lap ticks and labels under it). The slider's dot runs from SCRUB_INSET in at each end.
const SCRUB_INSET = 10   // px: half the dot's width (#scrub's thumb), as .strack's left and right
function scrubFrom(e) {
  if (e.target.id === 'scrub' || e.button !== 0 || !race.value) return
  const bar = e.currentTarget
  const jump = ev => {
    const r = bar.getBoundingClientRect()
    t.value = clamp((ev.clientX - r.left - SCRUB_INSET) / (r.width - 2 * SCRUB_INSET), 0, 1) * end.value
  }
  const stop = () => { bar.removeEventListener('pointermove', jump); bar.removeEventListener('pointerup', stop); bar.removeEventListener('pointercancel', stop) }
  jump(e)
  bar.setPointerCapture(e.pointerId)
  bar.addEventListener('pointermove', jump)
  bar.addEventListener('pointerup', stop)
  bar.addEventListener('pointercancel', stop)
}

// ---------------------------------------------------------------- floating panels
const place = reactive({ timing: null, options: null, laps: null, help: null })   // { left, top } in px
const savedPos = reactive(store.get('pos', {}))                        // where the viewer dragged each panel
const dragging = ref(null)

// a hidden panel slides toward its nearer side edge; -100% is its own width, so no measuring needed
function panelStyle(key) {
  const p = place[key]
  if (!p || compact.value) return {}   // compact: drawers, placed by CSS
  const W = root.value?.clientWidth ?? 0, nearLeft = p.left < W / 2
  return { left: `${p.left}px`, top: `${p.top}px`, '--offx': nearLeft ? `calc(-100% - ${p.left + 24}px)` : `${W - p.left + 24}px` }
}

// side panels sit between the bars; default spots, or where the viewer dragged them, always kept on screen
function layout() {
  if (!root.value) return
  barH.value = bar.value.offsetHeight
  botH.value = bottomEl.value.offsetHeight
  const W = root.value.clientWidth, H = fitH.value, top = barH.value + 12, floor = H - botH.value - 28
  const put = (key, x, y) => {
    const [px, py] = savedPos[key] || [x, y], el = panelEls[key].value
    place[key] = { left: clamp(px, 0, Math.max(0, W - el.offsetWidth)), top: clamp(py, 0, Math.max(0, H - 48)) }
  }
  const opts = optionsEl.value, laps = lapsEl.value
  put('timing', 16, top)
  put('options', W - opts.offsetWidth - 16, top)
  // lap times under the options panel, or beside it when there's no room underneath
  const under = top + (vis.options ? opts.offsetHeight + 12 : 0)
  if (!vis.options || under + laps.offsetHeight <= floor) put('laps', W - laps.offsetWidth - 16, under)
  else put('laps', W - opts.offsetWidth - laps.offsetWidth - 28, top)
  put('help', 16, Math.max(top, floor - helpEl.value.offsetHeight))   // bottom left, above the playback bar
}
watch(() => [vis.charts, vis.options, vis.laps, vis.timing, vis.help], () => nextTick(layout))

// drag a panel by its title bar (not its × button)
function startDrag(key, e) {
  if (e.button !== 0 || e.target.closest('button')) return
  e.preventDefault()
  if (compact.value) return swipeDrawer(key, e)
  const handle = e.currentTarget, ox = e.clientX - place[key].left, oy = e.clientY - place[key].top
  const W = root.value.clientWidth, el = panelEls[key].value
  handle.setPointerCapture(e.pointerId)
  dragging.value = key
  const move = ev => {
    place[key] = { left: clamp(ev.clientX - ox, 0, W - el.offsetWidth), top: clamp(ev.clientY - oy, 0, fitH.value - 48) }
  }
  const up = () => {
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('pointerup', up)
    handle.removeEventListener('pointercancel', up)
    dragging.value = null
    savedPos[key] = [place[key].left, place[key].top]
    store.set('pos', savedPos)
  }
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', up)
  handle.addEventListener('pointercancel', up)
}
// compact: a drawer follows a finger dragging its title bar right, and closes past 60 px (or springs back)
function swipeDrawer(key, e) {
  const handle = e.currentTarget, el = panelEls[key].value, x0 = e.clientX
  handle.setPointerCapture(e.pointerId)
  dragging.value = key
  const move = ev => { el.style.transform = `translateX(${Math.max(0, ev.clientX - x0)}px)` }
  const up = ev => {
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('pointerup', up)
    handle.removeEventListener('pointercancel', up)
    dragging.value = null
    el.style.transform = ''
    if (ev.type === 'pointerup' && ev.clientX - x0 > 60) vis[key] = false
  }
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', up)
  handle.addEventListener('pointercancel', up)
}
// double-click a title bar: back to its default spot
function unpin(key, e) {
  if (e.target.closest('button')) return
  delete savedPos[key]
  store.set('pos', savedPos)
  layout()
}

// ---------------------------------------------------------------- page lifecycle
// the replay fills the window (from wherever it starts; a landscape phone is only ~360-460 px tall)
function fit() {
  fitH.value = Math.max(240, window.innerHeight - root.value.getBoundingClientRect().top - window.scrollY)
}
let resizeTimer
function onResize() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => { fit(); nextTick(layout) }, 150)
}
const onDragover = e => e.preventDefault()
function onDrop(e) {
  e.preventDefault()
  openFile(e.dataTransfer.files[0])
}
const prevTitle = document.title
// the top bar wraps and the bottom panel grows with the charts; re-measure whenever either changes size
const barsResized = new ResizeObserver(() => layout())

onMounted(() => {
  fit()
  map = createReplayMap(canvas.value, { view, onHover, onTap: onMapTap, onDoubleTap, onLineJump, onError: () => { mapError.value = NO_3D_GRAPHICS } })
  compactQuery.addEventListener('change', onCompactChange)
  stopDrawing = watchEffect(() => { void prefsStore.darkMode; map.draw() })   // draw() reads view(), so any change it shows redraws; plus theme flips
  barsResized.observe(bar.value)
  barsResized.observe(bottomEl.value)
  document.addEventListener('keydown', onKeydown, true)
  document.addEventListener('keyup', onKeyup, true)
  window.addEventListener('resize', onResize)
  window.addEventListener('dragover', onDragover)
  window.addEventListener('drop', onDrop)
})
onBeforeUnmount(() => {
  playing.value = false
  stopDrawing?.()
  map?.dispose()
  barsResized.disconnect()
  clearTimeout(tapFxTimer)
  compactQuery.removeEventListener('change', onCompactChange)
  clearTimeout(resizeTimer)
  document.removeEventListener('keydown', onKeydown, true)
  document.removeEventListener('keyup', onKeyup, true)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('dragover', onDragover)
  window.removeEventListener('drop', onDrop)
  document.title = prevTitle
})
</script>

<style scoped>
/* Theater layout (design 06A): the 3D map fills the box; the panels float over it, see-through, and slide away
   when switched off. Colors follow the site's "Grid Break" palette in both themes: light is the default, and the
   site's .dark class (prefsStore) switches to the black slab. The map canvas reads these same tokens. */
.replay {
  color-scheme: light;
  --bg: #EFEFED; --panel: #FFFFFF; --fg: #16150F; --muted: #3B3B39; --faint: #5F5F5D;
  --ink-rgb: 22, 21, 15;             /* ink, for see-through tints, tracks and borders */
  --glass-rgb: 239, 239, 237;        /* panel / tooltip background, see-through at --op */
  --line: rgba(var(--ink-rgb), .18); --grid: #D9D9D6; --rule: rgba(var(--ink-rgb), .1);
  --accent: #C41E1E;                 /* the site's red */
  --s1: #C41E1E; --s2: #16150F;      /* focus racer red, compare racer ink */
  --on-s1: #FFFFFF; --on-s2: #FFFFFF; --on-other: #FFFFFF;   /* position numbers on the map's car dots */
  --other: #7A7A76;                  /* everyone else's dots and thin lines */
  --ramp-lo: #F4CBC8; --ramp-hi: #8C0606;   /* focus line: pale red (grip) to deep red (sliding / fast) */
  --ramp2-lo: #DCCBF5; --ramp2-hi: #4B1D8F; /* compare line: pale lavender (grip) to deep purple (sliding / fast) */
  --road: #3A3833;                   /* the track's road: an ink slab, under the red focus line and the grays */
  --display: "Hey November", "Switzer", "Helvetica Neue", Helvetica, Arial, sans-serif;
  --body: "Switzer", "Helvetica Neue", Helvetica, Arial, sans-serif;
  position: relative; overflow: hidden; background: var(--bg); color: var(--fg); font: 16px/1.45 var(--body);
}
/* the whole selector inside :global(): Vue drops anything after a bare :global(.dark) */
:global(.dark .replay) {
  color-scheme: dark;
  --bg: #000000; --panel: #0A0A0A; --fg: #F5F4F0; --muted: #B4B2A9; --faint: #93918A;
  --ink-rgb: 245, 244, 240; --glass-rgb: 10, 10, 10;
  --grid: #232321;
  --accent: #E5332F;                 /* the site's red (dark-theme step) */
  --s1: #E5332F; --s2: #D9D7D0;      /* focus racer red, compare racer warm white */
  --on-s1: #FFFFFF; --on-s2: #0A0A0A; --on-other: #FFFFFF;
  --other: #7A7872;                  /* everyone else's dots and thin lines: bright enough to follow on black */
  --ramp-lo: #4A1311; --ramp-hi: #FF5B50;   /* focus line: dim red (grip) to bright red (sliding / fast) */
  --ramp2-lo: #3D2266; --ramp2-hi: #C9A2FF; /* compare line: dim purple (grip) to bright lavender (sliding / fast) */
  --road: #C9C6BC;                   /* the road: a light slab on black, the racers' lines dark-on-light over it */
}
.replay *, .replay *::before, .replay *::after { box-sizing: border-box; }
.ov { font-weight: 500; font-size: 12px; line-height: 1; letter-spacing: .2em; text-transform: uppercase; }
.num, td.n { font-variant-numeric: tabular-nums; }
.faint { color: var(--faint); }
.muted { color: var(--muted); }
.fg { color: var(--fg); }
.stack { display: flex; flex-direction: column; gap: 12px; }

#map { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
#map.dragging { cursor: grabbing; }
.empty { position: absolute; left: 0; right: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
  color: var(--muted); pointer-events: none; text-align: center; padding: 0 16px; }
.empty strong { font-size: 20px; }

/* panels */
.glass { position: absolute; z-index: 2; background: rgba(var(--glass-rgb), var(--op)); border: 1px solid var(--line); color: var(--fg);
  transition: transform .3s cubic-bezier(.2, .8, .2, 1), opacity .3s, visibility 0s; }
.glass.off { opacity: 0; visibility: hidden; pointer-events: none; transition: transform .3s cubic-bezier(.2, .8, .2, 1), opacity .3s, visibility 0s .3s; }
@media (prefers-reduced-motion: reduce) { .glass, .glass.off { transition: none; } }
.ph { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; color: var(--muted); }
.ph button { width: 36px; height: 36px; min-height: 0; padding: 0; border: 0; background: transparent; color: var(--muted); font-size: 26px; line-height: 1; letter-spacing: 0; }
.ph button:hover { color: var(--fg); }
.ph .fold { margin-left: auto; margin-right: -10px; display: grid; place-items: center; }   /* the ▾, beside the × */
/* a folded panel (desktop): just its title bar, so the map behind it is clear */
.replay:not(.compact) .float.folded > :not(.ph) { display: none; }
.replay:not(.compact) .float.folded .ph { margin-bottom: 0; }

#bar { left: 0; right: 0; top: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 10px 20px;
  background: rgba(var(--glass-rgb), min(.92, calc(var(--op) + .15))); border-width: 0 0 1px; }
/* back, before the track name: a bare chevron, phone-style, with a 36px tap target (unset: not the bar's boxed buttons) */
#racelink { all: unset; box-sizing: border-box; cursor: pointer; display: inline-grid; place-items: center; width: 28px; height: 36px; margin-right: -6px; color: var(--fg); }
#racelink:hover { color: var(--accent); }
#racelink:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
#title { font-family: var(--display); font-weight: 400; font-size: 32px; line-height: .86; margin: 0; }
#titleblock, #facts { display: contents; }   /* desktop: the title, meta and load message are items in the bar's row */
#meta, #loadmsg { color: var(--muted); }
#loadmsg { font-size: 14px; }
.show { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; border: 0; }
.show label { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; cursor: pointer; border: 1px solid var(--line); color: var(--faint); }
.show label:has(input:checked) { border-color: rgba(var(--ink-rgb), .6); color: var(--fg); }
.show input, td.c input { accent-color: var(--accent); margin: 0; width: 20px; height: 20px; cursor: pointer; vertical-align: middle; }
th.c, td.c { text-align: center; }
/* Live timing's map toggles: per row, a red button when on and an outlined one when off; in the header, toggle-all icons */
.pair { display: inline-flex; gap: 4px; vertical-align: middle; }
.tog, .hbtn { all: unset; box-sizing: border-box; display: inline-grid; place-items: center; width: 30px; height: 30px; cursor: pointer; }
.tog { border: 1px solid var(--line); color: var(--faint); }
.tog.on { background: var(--accent); border-color: var(--accent); color: #FFFFFF; }
.tog.muted { opacity: .4; }   /* a label whose dot is hidden: it won't show until the dot does */
.hbtn { color: var(--muted); }
.hbtn.some { opacity: .55; }
.hbtn.none { opacity: .3; }
.hbtn:hover { opacity: 1; color: var(--fg); }
.right { margin-left: auto; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }

/* floating panels: sized to their content (up to the space between the bars), dragged by their title bar */
.float { left: 16px; top: calc(var(--barH) + 12px); max-height: calc(100% - var(--barH) - var(--botH) - 40px); max-width: calc(100% - 32px); overflow: auto; }
.float.off { transform: translateX(var(--offx, -120%)); }
.float .ph { cursor: grab; user-select: none; touch-action: none; }
.float.dragging { transition: none; box-shadow: 0 18px 40px rgba(0, 0, 0, .3); }
.float.dragging .ph { cursor: grabbing; }
.grip { display: inline-flex; align-items: center; gap: 8px; }
#pTiming { width: max-content; padding: 12px 0 4px; }
#pTiming .ph { padding: 0 14px; }
#pTiming .pickers { padding: 0 14px 12px; gap: 10px; }
/* the hint wraps to the table's width instead of widening the panel (which stretched the table's columns) */
#pTiming .fitnote { width: 0; min-width: 100%; box-sizing: border-box; padding: 8px 14px; }
#pOptions { width: 320px; padding: 12px 14px; }
#pLaps { width: max-content; max-width: min(560px, calc(100% - 32px)); padding: 12px 14px; }
#pHelp { width: max-content; padding: 12px 14px; }
.lapscroll { margin: 0 -14px; overflow-x: auto; }   /* long races: the lap columns scroll inside the capped panel */
#pBottom { left: 16px; right: 16px; bottom: 16px; padding: 10px 16px 12px; }

/* controls */
button, select { font: 500 12px/1 var(--body); letter-spacing: .2em; text-transform: uppercase; color: var(--fg); background: transparent;
  border: 1px solid var(--line); min-height: 36px; padding: 0 12px; cursor: pointer; border-radius: 0; }
select { letter-spacing: normal; text-transform: none; font-size: 15px; background: var(--panel); min-width: 0; max-width: 100%; }
button:hover, select:hover { border-color: var(--muted); }
button:disabled { opacity: .4; cursor: default; border-color: var(--line); }
button:focus-visible, select:focus-visible, input:focus-visible, canvas:focus-visible, tr:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
button.on { background: var(--fg); color: var(--panel); border-color: var(--fg); }
#zin, #zout { font-size: 20px; letter-spacing: 0; }
#heights .mult { font-size: 15px; letter-spacing: .05em; }
#speeds { min-height: 44px; }
#play { background: var(--accent); border-color: var(--accent); color: #fff; min-width: 56px; min-height: 44px; padding: 0; display: inline-grid; place-items: center; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.seg { display: inline-flex; gap: 4px; }
.field { display: flex; flex-direction: column; gap: 6px; }
.field > span { color: var(--faint); }
.grid3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
.grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.key { display: inline-block; width: 14px; height: 3px; vertical-align: middle; margin-right: 6px; }
/* key + controls at the foot of Map options */
.legend { display: flex; flex-direction: column; gap: 10px; border-top: 1px solid var(--line); padding-top: 12px; font-size: 14px; color: var(--muted); }
.legend .ov { color: var(--faint); }
.stack > .legend:first-child, #pHelp .legend { border-top: 0; padding-top: 0; }   /* first section under a panel title */
.lrow { display: grid; gap: 4px; }
.lrow .who { display: flex; align-items: center; gap: 8px; color: var(--fg); font-weight: 700; min-width: 0; }
.lrow .who span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lrow .ends { display: flex; justify-content: space-between; color: var(--faint); font-size: 12.5px; }
.ramp { display: block; height: 6px; background: linear-gradient(90deg, var(--ramp-lo), var(--ramp-hi)); }
.ramp.two { background: linear-gradient(90deg, var(--ramp2-lo), var(--ramp2-hi)); }
.legend .foot { color: var(--faint); font-size: 12.5px; line-height: 1.5; }
.help { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 12px; margin: 0; }
.help dt { color: var(--fg); font-weight: 700; white-space: nowrap; }
.help .arrows { display: flex; align-items: center; gap: 4px; }
.help dd { margin: 0; color: var(--muted); }

/* every slider but the timeline: thin track filled from --a to --b (fractions of the track), round red handle.
   The fill is inset by half the handle so it ends under the handle's center. */
input[type=range]:not(#scrub) { -webkit-appearance: none; appearance: none; height: 20px; margin: 0; min-width: 0; cursor: pointer; background:
  linear-gradient(90deg, transparent calc((8px + (100% - 16px) * var(--a, 0)) * var(--inset, 0)), var(--fg) 0, var(--fg) calc(8px + (100% - 16px) * var(--b, 0)), transparent 0) 0 50% / 100% 4px no-repeat,
  linear-gradient(rgba(var(--ink-rgb), .25), rgba(var(--ink-rgb), .25)) 0 50% / 100% 4px no-repeat; }
input[type=range]:not(#scrub)::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: var(--accent); border: 3px solid var(--panel); }
input[type=range]:not(#scrub)::-moz-range-thumb { width: 10px; height: 10px; border-radius: 50%; background: var(--accent); border: 3px solid var(--panel); }
input[type=range]:not(#scrub)::-moz-range-track { background: transparent; }
input[type=range]:not(#scrub):focus-visible { outline: none; }
input[type=range]:not(#scrub):focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 2px var(--fg); }
input[type=range]:not(#scrub):focus-visible::-moz-range-thumb { box-shadow: 0 0 0 2px var(--fg); }
.note { color: var(--faint); font-size: 13.5px; margin: 0; }
.err { color: var(--accent); font-weight: 700; }
#clock { font-weight: 700; min-width: 5.5ch; }

/* timeline scrubber: thin track, played part filled, a tick + label at each lap start, round red handle.
   Track, ticks and labels are inset by half the handle so they line up with where the native handle travels. */
.scrub { flex: 1 1 240px; position: relative; height: 38px; min-width: 0; cursor: pointer; user-select: none; touch-action: none; }
.strack { position: absolute; left: 10px; right: 10px; top: 8px; height: 4px; background: rgba(var(--ink-rgb), .25); }
.sfill { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: var(--fg); }
#sticks i { position: absolute; top: -5px; width: 2px; height: 14px; margin-left: -1px; background: var(--muted); }
.slabels { position: absolute; left: 10px; right: 10px; top: 26px; height: 10px; color: var(--faint); }
.slabels span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.slabels span:first-child { transform: none; }
.slabels span:last-child { transform: translateX(-100%); }
#scrub { position: absolute; left: 0; right: 0; top: 0; width: 100%; height: 20px; margin: 0; background: transparent; -webkit-appearance: none; appearance: none; cursor: pointer; }
#scrub::-webkit-slider-runnable-track { height: 20px; background: transparent; }
#scrub::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); border: 3px solid var(--panel); }
#scrub::-moz-range-track { height: 20px; background: transparent; }
#scrub::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: var(--accent); border: 3px solid var(--panel); }
#scrub:focus-visible { outline: none; }
#scrub:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 2px var(--fg); }
#scrub:focus-visible::-moz-range-thumb { box-shadow: 0 0 0 2px var(--fg); }

/* tables */
table { border-collapse: collapse; width: 100%; font-size: 14.5px; }
th { font-weight: 500; font-size: 11.5px; letter-spacing: .2em; text-transform: uppercase; color: var(--faint); text-align: left; padding: 6px; white-space: nowrap; }
td { padding: 5px 6px; border-top: 1px solid var(--rule); white-space: nowrap; }
th:first-child, td:first-child { padding-left: 14px; }
th:last-child, td:last-child { padding-right: 14px; }
th.n, td.n { text-align: right; }
/* Columns in groups (position + driver · lap · speed + gear · grip · health · map buttons): tight inside a group,
   a wider gap between groups, and a short faint divider (the middle of the row, not its full height) where each starts.
   g = a group's first cell, ge = its last; the expanded setup row has no dividers. */
#timing .g { padding-left: 16px; }   /* = .ge's right padding, so each divider sits mid-gap and a one-column group is centred between its dividers */
#timing .ge { padding-right: 16px; }
#timing .laptime { padding-left: 16px; }   /* two right-aligned numbers otherwise read tighter than speed + the centred gear */
#timing tr:not(.setup) > .g { position: relative; }
#timing tr:not(.setup) > .g::before { content: ""; position: absolute; left: 0; top: 28%; bottom: 28%; width: 1px; background: rgba(var(--ink-rgb), .16); }
#timing tbody tr { cursor: pointer; }
#timing tbody tr:hover td { background: rgba(var(--ink-rgb), .06); }
/* focused racer: light highlight + red edge bar, not a red fill, so the red grip squares stay readable */
tr.focus td { background: rgba(var(--ink-rgb), .1); }
tr.focus td:first-child { box-shadow: inset 3px 0 0 var(--s1); color: var(--s1); }
tr.focus .driver > div > div:first-child { font-weight: 700; }
tr.compare td:first-child { box-shadow: inset 3px 0 0 var(--s2); }
.pos { font-weight: 900; }
.car { color: var(--faint); font-size: 12.5px; }
.driver { display: flex; gap: 8px; align-items: center; max-width: 190px; }
.driver > div { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.gear { font-weight: 900; }
.caret { width: 28px; min-height: 28px; padding: 0; border: 0; color: var(--muted); display: inline-flex; align-items: center; justify-content: center; }
.caret:hover { color: var(--fg); }
.caret svg { transition: transform .2s; }
.caret.open svg { transform: rotate(180deg); }
/* a racer's setup, opened under their Live timing row */
/* the expanded setup row reads as part of its racer's row: the same tint, the same colour bar, and hovering either one
   lights both (tr:hover td already covers the setup row itself) */
#timing tr.setup { cursor: default; }
tr.focus + tr.setup td { background: rgba(var(--ink-rgb), .1); }
tr.focus + tr.setup td:first-child { box-shadow: inset 3px 0 0 var(--s1); }
tr.compare + tr.setup td:first-child { box-shadow: inset 3px 0 0 var(--s2); }
#timing tbody tr:hover + tr.setup td, #timing tbody tr:has(+ tr.setup:hover) td { background: rgba(var(--ink-rgb), .06); }
#timing tr.setup td { border-top: 0; padding-top: 2px; padding-bottom: 10px; }
/* under the driver's name: label above value, one column per item */
.setup dl { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 22px; margin: 0; }
.setup dl > div { display: grid; gap: 4px; }
.setup dt { font-size: 10.5px; line-height: 1; letter-spacing: .2em; text-transform: uppercase; color: var(--faint); }
.setup dd { margin: 0; display: flex; align-items: center; gap: 4px; min-height: 18px; font-size: 13.5px; color: var(--fg); font-variant-numeric: tabular-nums; }
.clip { max-width: 90px; overflow: hidden; text-overflow: ellipsis; }
.wheels { display: inline-grid; grid-template-columns: repeat(2, 8px); gap: 2px 3px; vertical-align: middle; }
.wheels i { display: block; width: 8px; height: 10px; border: 1px solid var(--line); }
.hicon { display: inline-block; vertical-align: middle; }
.slipcell { display: flex; align-items: center; justify-content: center; gap: 6px; }
/* sized for a triangle and two digits, so the angle and the wheels stay centered without jumping as the number changes */
.slipcell .drift { display: inline-flex; align-items: center; justify-content: flex-end; gap: 3px; min-width: calc(12px + 3ch); }
.slipcell .drift svg { flex: none; }
.wheels.approx { opacity: .45; }
.health { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.health .num { font-weight: 700; min-width: 4ch; text-align: right; }
/* panel damage: a car seen from above, front at the top, each side shaded by its damage */
.panels { display: inline-block; vertical-align: middle; width: 20px; height: 30px; border: 5px solid; border-radius: 4px;
  border-color: var(--front) var(--right) var(--rear) var(--left);
  box-shadow: 0 0 0 1px var(--line), inset 0 0 0 1px var(--line); }   /* edges, so white panels show on the light theme */
#laps td.fastest { color: var(--accent); font-weight: 700; }
#laps td.best { font-weight: 700; }

/* charts, stacked: one row per measure, label column on the left */
.charts { display: grid; grid-template-columns: 74px minmax(0, 1fr); align-items: center; gap: 2px 10px; margin-top: 8px; }
.charts > .ov { color: var(--muted); }
.chartname { display: flex; align-items: center; gap: 4px; }
.chartx { width: 22px; min-height: 22px; height: 22px; padding: 0; border: 0; background: transparent; font-size: 18px; line-height: 1; flex: none; }
.chartx:hover { color: var(--fg); }
.addchart { margin-top: 8px; gap: 6px; flex-wrap: wrap; }

/* the map's hover card */
.info { all: unset; display: inline-flex; vertical-align: -2px; margin-left: 6px; color: var(--faint); cursor: help; }
.info:hover, .info:focus-visible { color: var(--fg); }
.tip.infotip { width: 256px; box-sizing: border-box; transform: translateX(-50%); white-space: pre-line; line-height: 1.45; z-index: 6; }
.tip.infotip.fit { width: auto; }
/* roster hover cards: labels styled like the map's car card, values right-aligned in Left / Right columns
   (:deep, since scoped styles don't reach v-html content) */
.infotip :deep(:is(.tiphead, .tipgrid b)) { color: var(--faint); font-size: 11.5px; font-weight: 400; letter-spacing: .2em; text-transform: uppercase; }
.infotip :deep(.tiphead) { margin-bottom: 4px; }
.infotip :deep(.tipgrid) { display: grid; grid-template-columns: auto auto auto; gap: 3px 14px; align-items: baseline; }
.infotip :deep(.tipgrid span) { text-align: right; color: var(--fg); font-weight: 700; font-variant-numeric: tabular-nums; }
.infotip :deep(.tipgrid .both) { grid-column: span 2; text-align: center; }
.infotip :deep(.tipnote) { max-width: 220px; margin-top: 6px; white-space: normal; color: var(--faint); font-size: 11.5px; line-height: 1.35; }
.tip { position: absolute; z-index: 4; pointer-events: none; background: rgba(var(--glass-rgb), .94); border: 1px solid var(--line); padding: 8px 10px; font-size: 14px; white-space: nowrap; }
.cartip { display: grid; gap: 6px; min-width: 200px; }
.cartip .who { display: flex; gap: 10px; align-items: center; color: var(--fg); font-weight: 700; line-height: 1.25; }
.cartip .who .big { font-size: 26px; font-weight: 900; line-height: 1; letter-spacing: -.02em; font-variant-numeric: tabular-nums; color: var(--accent); }
.cartip .who .car { font-weight: 500; }
.cartip dl { display: grid; grid-template-columns: auto auto; gap: 3px 14px; margin: 0; align-items: center; }
.cartip dt { color: var(--faint); font-size: 11.5px; letter-spacing: .2em; text-transform: uppercase; }
.cartip dd { margin: 0; text-align: right; color: var(--fg); font-weight: 700; font-variant-numeric: tabular-nums; }
.cartip .approxmark { font-size: 16px; letter-spacing: 0; color: var(--fg); }
.cartip .note { max-width: 220px; white-space: normal; color: var(--faint); font-size: 11.5px; line-height: 1.35; }

/* ================================================================ compact layout (phones; see `compact` in the script) */
.cbtn { all: unset; box-sizing: border-box; display: inline-grid; place-items: center; min-width: 36px; height: 36px; padding: 0 8px;
  color: var(--fg); border: 1px solid var(--line); cursor: pointer; font: 500 11.5px/1 var(--body); letter-spacing: .18em; text-transform: uppercase; }
.cbtn[aria-expanded="true"] { background: var(--fg); color: var(--panel); border-color: var(--fg); }
.cbtn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

/* header: one row; the track over a one-line subtitle of the race facts, then full screen (the panel switches are the rail) */
.replay.compact #bar { flex-wrap: nowrap; gap: 8px; padding: 6px max(10px, env(safe-area-inset-right, 0px)) 6px max(10px, env(safe-area-inset-left, 0px)); }
.replay.compact #racelink { flex: none; }
.replay.compact #titleblock { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 0 1 auto; }
.replay.compact #title { font-size: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 3px; }
.replay.compact #facts { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12.5px; line-height: 1.2; color: var(--muted); }
.replay.compact #facts > span { font: inherit; letter-spacing: normal; text-transform: none; }   /* one plain run, not meta's spaced caps */
.replay.compact #meta + #loadmsg:not(:empty)::before { content: " · "; }
.replay.compact #immbtn { margin-left: auto; }
.replay.compact #panelmenu { display: none; }   /* the desktop panel switches and opacity: the rail stands in for them */

/* the icon rail: down the right edge, from the header to the bottom; an icon per panel, filled while it's open */
.replay.compact { --railW: 48px; }
#rail { right: 0; top: var(--barH); bottom: 0; width: calc(var(--railW) + env(safe-area-inset-right, 0px)); z-index: 5;
  display: flex; flex-direction: column; align-items: center; gap: 6px; border-width: 0 0 0 1px;
  padding: 8px env(safe-area-inset-right, 0px) max(8px, env(safe-area-inset-bottom, 0px)) 0; }
.railbtn { all: unset; box-sizing: border-box; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 8px;
  color: var(--muted); cursor: pointer; }
.railbtn.on { background: var(--fg); color: var(--panel); }
.railbtn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

/* playback bar: tighter, a ▶ icon, and the scrubber's Start / Finish words dropped (L2… stay); it stops at the rail */
.replay.compact #pBottom { left: 8px; right: calc(var(--railW) + env(safe-area-inset-right, 0px) + 8px); bottom: max(8px, env(safe-area-inset-bottom, 0px)); padding: 6px 10px; }
.replay.compact #pBottom > .row { flex-wrap: nowrap; gap: 8px; }
.replay.compact #play { min-width: 44px; }
.replay.compact #clock { font-size: 14px; min-width: 5ch; }
.replay.compact #duration { display: none; }
.replay.compact .slabels span:first-child, .replay.compact .slabels span:last-child { display: none; }

/* panels: drawers beside the rail, one at a time, between the header and the playback bar, leaving most of the map in
   view on the left; the rail icon again, a drag of the title bar to the right, or × closes one */
.replay.compact .float { left: auto; right: calc(var(--railW) + env(safe-area-inset-right, 0px)); top: var(--barH); bottom: calc(var(--botH) + max(8px, env(safe-area-inset-bottom, 0px)) + 6px);
  max-height: none; z-index: 4; border-width: 0 0 0 1px; padding-left: 14px; padding-right: 14px;
  background: rgba(var(--glass-rgb), .97); box-shadow: -12px 0 30px rgba(0, 0, 0, .2); }
.replay.compact :is(#pTiming, #pOptions, #pLaps, #pHelp) { width: min(420px, 50%); max-width: none; }   /* (each panel sets its own width) */
.replay.compact .float.off { transform: translateX(105%); }
.replay.compact .float .ph { cursor: default; }

/* phone panels: denser type and spacing than desktop, so a drawer shows a useful amount; controls stay tap-sized */
.replay.compact .float table { font-size: 13px; }
.replay.compact .float th { font-size: 10px; padding: 4px; }
.replay.compact .float td { padding: 3px 4px; }
.replay.compact .float :is(th, td):first-child { padding-left: 8px; }   /* clear of the focus / compare row's 3px stripe */
.replay.compact #timing .g { padding-left: 10px; }
.replay.compact #timing .ge { padding-right: 10px; }
.replay.compact .hicon { width: 18px; height: 18px; }
/* the Roster: one line per driver, the car name beside the name rather than under it */
.replay.compact .driver > div { display: flex; align-items: baseline; gap: 6px; white-space: nowrap; }
.replay.compact .car { font-size: 11px; overflow: hidden; text-overflow: ellipsis; }
.replay.compact .tog, .replay.compact .hbtn { width: 28px; height: 28px; }
/* Focus and Compare: one short row, each label beside its dropdown */
/* phone: the Roster and Final results tables sit inside the same 14px inset as Help, not edge to edge as on desktop */
.replay.compact #pTiming { padding: 12px 14px; }
.replay.compact #pTiming :is(.ph, .fitnote) { padding-left: 0; padding-right: 0; }
.replay.compact .lapscroll { margin: 0; }
.replay.compact #pTiming .pickers { padding: 0 0 8px; gap: 8px; }
/* stacked, the labels in one column so both dropdowns start at the same x */
.replay.compact #pTiming .pickers { grid-template-columns: auto minmax(0, 1fr); }
.replay.compact #pTiming .pickers .field { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; gap: 6px; }
.replay.compact #pTiming .pickers .field > span { flex: none; font-size: 10px; }
.replay.compact .float select { min-height: 32px; font-size: 13px; padding: 0 6px; flex: 1; }
/* View options and Final results: tighter gaps and type */
.replay.compact .float .stack { gap: 8px; }
.replay.compact .float .legend { gap: 6px; padding-top: 8px; font-size: 13px; }
.replay.compact .float .field { gap: 4px; }
.replay.compact .float .ov { font-size: 10.5px; }
.replay.compact #pOptions .stack button:not(.info) { min-height: 32px; font-size: 11px; }   /* the option buttons, not the title bar's × */

/* full-screen map: the bars and drawers slide away; a play button and the way back stay */
.replay.immersive #bar { transform: translateY(-100%); }
.replay.immersive #rail { transform: translateX(110%); }
.replay.immersive #pBottom { transform: translateY(calc(100% + 24px)); }
.replay.immersive .float { opacity: 0; visibility: hidden; pointer-events: none; }
.immctl { position: absolute; left: max(12px, env(safe-area-inset-left, 0px)); bottom: max(12px, env(safe-area-inset-bottom, 0px)); z-index: 3;
  display: flex; gap: 8px; align-items: center; }
.immctl .playfab { all: unset; display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; background: var(--accent); color: #FFFFFF;
  box-shadow: 0 6px 16px rgba(0, 0, 0, .3); cursor: pointer; }
.immctl .playfab:focus-visible { outline: 2px solid var(--fg); outline-offset: 2px; }
.immctl .exitfab { width: 40px; height: 40px; background: rgba(var(--glass-rgb), .9); }

/* the double-tap flash: a shaded arc over the tapped side with the direction and seconds, or a play / pause badge mid-map */
.tapfx { position: absolute; top: var(--barH); bottom: var(--botH); width: calc(100% / 6); z-index: 1; pointer-events: none;   /* = the map's skip zone (SKIP_ZONE) */
  display: grid; place-items: center; background: rgba(var(--ink-rgb), .12); animation: tapfx .75s ease-out forwards; }
.replay.immersive .tapfx { top: 0; bottom: 0; }
.tapfx.left { left: 0; border-radius: 0 50% 50% 0 / 0 50% 50% 0; }
.tapfx.right { right: 0; border-radius: 50% 0 0 50% / 50% 0 0 50%; }
.tapfx.middle { left: 33%; width: 34%; background: none; }   /* just centers the play / pause badge */
.tapfx-skip { display: grid; justify-items: center; gap: 2px; color: var(--fg); font: 700 15px/1 var(--body); font-variant-numeric: tabular-nums;
  text-shadow: 0 0 8px rgba(var(--glass-rgb), .9); }
.tapfx .chev { font-size: 34px; line-height: .8; animation: tapfx-chev .75s ease-out; }
.tapfx.left .chev { --dx: -10px; }
.tapfx.right .chev { --dx: 10px; }
.tapfx-play { display: grid; place-items: center; width: 76px; height: 76px; border-radius: 50%; background: rgba(var(--ink-rgb), .55);
  color: var(--panel); animation: tapfx-pop .75s ease-out; }
@keyframes tapfx { 0% { opacity: 0; } 15% { opacity: 1; } 70% { opacity: 1; } 100% { opacity: 0; } }
@keyframes tapfx-chev { from { transform: translateX(0); } to { transform: translateX(var(--dx)); } }
@keyframes tapfx-pop { from { transform: scale(.8); } to { transform: scale(1.12); } }
@media (prefers-reduced-motion: reduce) { .tapfx, .tapfx .chev, .tapfx-play { animation: none; } }
</style>
