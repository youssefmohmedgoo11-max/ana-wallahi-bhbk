/* ============================================================
   أنا والله بحبك — محرك المشاهد
   HTML5 Video + تسلسل مشاهد + ترجمة متزامنة + تحكم في الصوت
   ============================================================ */
(function () {
  'use strict';

  var D = window.SITE_DATA;
  var $ = function (id) { return document.getElementById(id); };

  var dom = {
    scenes: {
      intro: $('scene-intro'),
      call: $('scene-call'),
      reply: $('scene-reply'),
      poem: $('scene-poem'),
      outro: $('scene-outro')
    },
    line1: $('introLine1'),
    line2: $('introLine2'),
    btnStart: $('btnStart'),
    vids: { call: $('vidCall'), reply: $('vidReply'), poem: $('vidPoem') },
    subs: { call: $('subCall'), reply: $('subReply'), poem: $('subPoem') },
    music: $('music'),
    btnSound: $('btnSound'),
    soundOff: $('soundOff'),
    soundWaves: $('soundWaves'),
    dots: $('dots'),
    dotEls: Array.prototype.slice.call(document.querySelectorAll('.dot')),
    outroText: $('outroText'),
    outroFinal: $('outroFinal'),
    btnRestart: $('btnRestart')
  };

  var state = { scene: 'intro', muted: false, started: false, timers: [] };
  var overlays = {};
  var subTimers = {};
  var musicRamp = null;

  /* ---------------- أدوات ---------------- */

  function later(fn, ms) { state.timers.push(window.setTimeout(fn, ms)); }

  function clearTimers() {
    state.timers.forEach(window.clearTimeout);
    state.timers = [];
  }

  /* طبقة رسائل داخل إطار الفيديو (فشل تحميل / انتظار ضغطة) */
  function makeOverlay(video) {
    var box = video.parentNode;
    var el = document.createElement('div');
    el.className = 'mediaerr';
    el.innerHTML = '<p class="mediaerr__msg"></p><button class="mediaerr__btn" type="button"></button>';
    box.appendChild(el);
    return {
      show: function (msg, label, cb) {
        el.querySelector('.mediaerr__msg').textContent = msg;
        var b = el.querySelector('.mediaerr__btn');
        b.textContent = label;
        b.onclick = cb;
        el.classList.add('is-on');
      },
      hide: function () { el.classList.remove('is-on'); }
    };
  }

  /* ---------------- الترجمة المتزامنة ---------------- */

  function setSub(node, text) {
    if (!node) return;
    if ((node.dataset.text || '') === text) return;
    node.dataset.text = text;
    var key = node.id;
    window.clearTimeout(subTimers[key]);
    if (!text) {
      node.classList.remove('is-on');
      subTimers[key] = window.setTimeout(function () {
        if (!node.dataset.text) node.textContent = '';
      }, 460);
      return;
    }
    node.classList.remove('is-on');
    subTimers[key] = window.setTimeout(function () {
      if (node.dataset.text !== text) return;
      node.textContent = text;
      node.classList.add('is-on');
    }, 240);
  }

  function bindCues(name) {
    var cfg = D[name], vid = dom.vids[name], node = dom.subs[name];
    if (!cfg || !vid || !node) return;
    vid.addEventListener('timeupdate', function () {
      var t = vid.currentTime, found = '';
      for (var i = 0; i < cfg.cues.length; i++) {
        var c = cfg.cues[i];
        if (t >= c.a && t < c.b) { found = c.t; break; }
      }
      setSub(node, found);
    });
    vid.addEventListener('seeking', function () { setSub(node, ''); });
  }

  /* ---------------- الصوت ---------------- */

  function fadeMusic(target, ms, done) {
    var m = dom.music;
    if (!m) return;
    if (musicRamp) { window.clearInterval(musicRamp); musicRamp = null; }
    var from = m.volume;
    var steps = Math.max(1, Math.round(ms / 60));
    var i = 0;
    if (target > 0 && !state.muted) {
      var p = m.play();
      if (p && p.catch) p.catch(function () {});
    }
    musicRamp = window.setInterval(function () {
      i++;
      m.volume = Math.max(0, Math.min(1, from + (target - from) * (i / steps)));
      if (i >= steps) {
        window.clearInterval(musicRamp);
        musicRamp = null;
        if (target === 0) m.pause();
        if (done) done();
      }
    }, 60);
  }

  function applyMute() {
    Object.keys(dom.vids).forEach(function (k) { dom.vids[k].muted = state.muted; });
    dom.music.muted = state.muted;
    dom.btnSound.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
    if (dom.soundOff) dom.soundOff.style.display = state.muted ? '' : 'none';
    if (dom.soundWaves) dom.soundWaves.style.display = state.muted ? 'none' : '';
  }

  /* ---------------- المشاهد ---------------- */

  function setScene(name) {
    Object.keys(dom.scenes).forEach(function (k) {
      dom.scenes[k].classList.toggle('is-active', k === name);
    });
    state.scene = name;
    var idx = D.order.indexOf(name);
    dom.dotEls.forEach(function (d, i) { d.classList.toggle('is-on', i === idx); });
    var chromeOn = name !== 'intro';
    dom.dots.classList.toggle('is-on', chromeOn);
    dom.btnSound.classList.toggle('is-on', chromeOn);
  }

  function playVideo(name) {
    var v = dom.vids[name];
    if (!v) return;
    v.muted = state.muted;
    var ov = overlays[name];
    var p = v.play();
    if (p && p.catch) {
      p.catch(function () {
        if (!ov) return;
        ov.show('المتصفح محتاج ضغطة عشان يكمّل التشغيل.', 'اضغطي للمتابعة', function () {
          ov.hide();
          var p2 = v.play();
          if (p2 && p2.catch) {
            p2.catch(function () {
              ov.show('مش قادر أشغّل الفيديو. اتأكدي من الاتصال بالنت.', 'كمّلي', function () {
                ov.hide(); advance(name);
              });
            });
          }
        });
      });
    }
  }

  function advance(name) {
    if (name === 'call') goReply();
    else if (name === 'reply') goPoem();
    else if (name === 'poem') goOutro();
  }

  function goReply() {
    setScene('reply');
    playVideo('reply');
    var v = dom.vids.poem;
    if (v) { v.preload = 'auto'; try { v.load(); } catch (e) {} }
  }

  function goPoem() {
    setScene('poem');
    playVideo('poem');
  }

  function goOutro() {
    setScene('outro');
    dom.dots.classList.remove('is-on');
    fadeMusic(D.audio.musicVolume, 2600);
    typeOutro();
  }

  /* ---------------- الكتابة كلمة كلمة ---------------- */

  function typeOutro() {
    dom.outroText.innerHTML = '';
    dom.outroFinal.classList.remove('is-on');
    dom.btnRestart.classList.remove('is-on');

    var words = [];
    D.outro.lines.forEach(function (line, li) {
      var p = document.createElement('p');
      p.className = 'outro__p';
      line.split(' ').forEach(function (w) {
        var s = document.createElement('span');
        s.className = 'w';
        s.textContent = w;
        p.appendChild(s);
        p.appendChild(document.createTextNode(' '));
        words.push(s);
      });
      dom.outroText.appendChild(p);
    });

    var i = 0;
    function tick() {
      if (state.scene !== 'outro') return;
      if (i >= words.length) {
        later(function () {
          dom.outroFinal.classList.add('is-on');
          later(function () { dom.btnRestart.classList.add('is-on'); }, D.timing.finalHold);
        }, D.timing.beforeFinal);
        return;
      }
      words[i].classList.add('is-on');
      i++;
      later(tick, D.timing.wordDelay);
    }
    later(tick, 500);
  }

  /* ---------------- البداية ---------------- */

  function introAnimation() {
    dom.line1.classList.remove('is-on');
    dom.line2.classList.remove('is-on');
    dom.btnStart.classList.remove('is-on');
    later(function () { dom.line1.classList.add('is-on'); }, 500);
    later(function () { dom.line2.classList.add('is-on'); }, 2700);
    later(function () { dom.btnStart.classList.add('is-on'); }, 4900);
  }

  function start() {
    if (state.started) return;
    state.started = true;
    dom.btnStart.classList.add('is-fading');
    dom.line1.classList.add('is-dim');
    dom.line2.classList.add('is-dim');
    fadeMusic(D.audio.musicVolume, 900);
    later(function () {
      setScene('call');
      fadeMusic(0, 1000);
      playVideo('call');
      var v = dom.vids.reply;
      if (v) { v.preload = 'auto'; try { v.load(); } catch (e) {} }
    }, D.timing.introHold);
  }

  function restart() {
    clearTimers();
    Object.keys(dom.vids).forEach(function (k) {
      var v = dom.vids[k];
      try { v.pause(); v.currentTime = 0; } catch (e) {}
    });
    setSub(dom.subs.call, '');
    setSub(dom.subs.reply, '');
    setSub(dom.subs.poem, '');
    dom.outroText.innerHTML = '';
    dom.outroFinal.classList.remove('is-on');
    dom.btnRestart.classList.remove('is-on');
    dom.btnStart.classList.remove('is-fading');
    dom.line1.classList.remove('is-dim');
    dom.line2.classList.remove('is-dim');
    state.started = false;
    fadeMusic(0, 400);
    setScene('intro');
    introAnimation();
  }

  /* ---------------- التهيئة ---------------- */

  function init() {
    Object.keys(dom.vids).forEach(function (name) {
      var v = dom.vids[name];
      overlays[name] = makeOverlay(v);
      bindCues(name);
      v.addEventListener('ended', function () {
        var wait = name === 'call' ? D.timing.afterCall
                 : name === 'reply' ? D.timing.afterReply
                 : D.timing.afterPoem;
        setSub(dom.subs[name], '');
        later(function () { advance(name); }, wait);
      });
      v.addEventListener('error', function () {
        overlays[name].show('مش قادر أحمّل الفيديو. اتأكدي من الاتصال بالنت.', 'كمّلي', function () {
          overlays[name].hide();
          advance(name);
        });
      });
    });

    dom.btnStart.addEventListener('click', start);
    dom.btnRestart.addEventListener('click', restart);
    dom.btnSound.addEventListener('click', function () {
      state.muted = !state.muted;
      applyMute();
    });

    applyMute();
    setScene('intro');
    introAnimation();

    /* محاولة تشغيل موسيقى المقدمة — لو المتصفح رفضها، بتبدأ مع ضغطة الزر */
    dom.music.volume = 0;
    var p = dom.music.play();
    if (p && p.then) {
      p.then(function () { fadeMusic(D.audio.musicVolume, 2200); })
       .catch(function () { /* محتاج ضغطة — هيبدأ مع «ابدئي الحكاية» */ });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
