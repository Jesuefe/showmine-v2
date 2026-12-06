import { isIOSShell } from '../utils/platform';
import { useState, useEffect, useRef, useCallback } from 'react';
import { setAdsBlocked } from '../services/admob';
import { runAdBreak } from '../services/adNetworks';
import { useParams, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Hls from 'hls.js';
import { progress as progressApi, social } from '../api/extras';
import { CommentSheet } from '../components/Comments';
import { WatchHero, WatchActions, WatchInfo, CommentsPreview, TrailerModal } from '../components/WatchDetails';
import { shareMovie } from '../services/share';
import client from '../api/client';
import { useKids } from '../context/KidsContext';
import { EpisodeDownload } from '../components/DownloadButton';
import { IconBadge } from '../components/Icon';
import { tapHaptic } from '../utils/feel';
import { kidsApi, blockedReason } from '../kids/api';
import KidsTimeGate from '../kids/KidsTimeGate';
import { useSubtitles, PlayerSettings, SkipIntro, NextEpisodeCard, pipSupported, togglePiP, EXTRAS_CSS } from '../components/PlayerExtras';

const API_BASE = 'https://v2.showmine.ng/api/v2';
const plog = (o) => { try { fetch(`${API_BASE}/playerlog.php`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...o, ua: navigator.userAgent.slice(0, 90), v: '2.0.23' }), keepalive: true }).catch(() => {}); } catch { /* ignore */ } };

function getYouTubeId(url) {
  if (!url) return '';
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/);
  return m ? m[1] : '';
}

function MovieCard({ movie }) {
  const navigate = useNavigate();
  return (
    <div onClick={() => navigate(`/watch/${movie.slug}`)}
      style={{ flexShrink: 0, width: 120, cursor: 'pointer' }}>
      <div style={{
        position: 'relative', aspectRatio: '2/3',
        background: '#161616', borderRadius: 10, overflow: 'hidden'
      }}>
        {movie.cover_image
          ? <img src={movie.cover_image} alt={movie.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <div style={{ width: '100%', height: '100%', background: '#1a1a1a' }} />}
        {movie.is_free && (
          <span style={{
            position: 'absolute', top: 6, left: 6,
            background: 'rgba(34,197,94,.95)', color: '#fff',
            fontSize: '.5rem', fontWeight: 900, padding: '2px 6px',
            borderRadius: 4, textTransform: 'uppercase'
          }}>FREE</span>
        )}
      </div>
      <div style={{ padding: '5px 2px 0' }}>
        <div style={{
          fontSize: '.72rem', fontWeight: 700, color: 'rgba(255,255,255,.8)',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
        }}>{movie.title}</div>
        <div style={{ fontSize: '.6rem', color: 'rgba(255,255,255,.25)', marginTop: 2 }}>
          {movie.release_year}
        </div>
      </div>
    </div>
  );
}

// 
// SHOWMINE PLAYER
// 
// Transparent 1x1 poster: stops Android WebView drawing its grey play-icon placeholder.
const BLANK_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

function PlayerLoader({ backdrop, title }) {
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: '#000', pointerEvents: 'none' }}>
      {backdrop && <img src={backdrop} alt="" style={{ position: 'absolute', inset: '-10%', width: '120%', height: '120%', objectFit: 'cover', filter: 'blur(28px) brightness(.35) saturate(1.3)', animation: 'smKen 9s ease-in-out infinite alternate' }} />}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 50%, rgba(229,9,20,.18), transparent 55%)' }} />
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        <div style={{ position: 'relative', width: 78, height: 78 }}>
          <svg width="78" height="78" viewBox="0 0 78 78" style={{ position: 'absolute', inset: 0, animation: 'spin 1.1s linear infinite' }}>
            <circle cx="39" cy="39" r="34" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="4" />
            <circle cx="39" cy="39" r="34" fill="none" stroke="#e50914" strokeWidth="4" strokeLinecap="round" strokeDasharray="60 154" />
          </svg>
          <svg width="78" height="78" viewBox="0 0 78 78" style={{ position: 'absolute', inset: 0, animation: 'spin 1.8s linear infinite reverse' }}>
            <circle cx="39" cy="39" r="25" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2" strokeLinecap="round" strokeDasharray="22 135" />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            {[0, 1, 2, 3].map(i => <span key={i} style={{ width: 3.5, height: 18, borderRadius: 2, background: '#fff', transformOrigin: 'center', animation: `smEq .9s ease-in-out ${i * .12}s infinite` }} />)}
          </div>
        </div>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, letterSpacing: '.32em', fontSize: '.8rem', paddingLeft: '.32em', background: 'linear-gradient(90deg, rgba(255,255,255,.35) 0%, #fff 45%, #e50914 55%, rgba(255,255,255,.35) 100%)', backgroundSize: '250% 100%', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', animation: 'smSweep 1.8s linear infinite' }}>SHOWMINE</div>
        {title && <div style={{ fontSize: '.7rem', color: 'rgba(255,255,255,.45)', maxWidth: 240, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>}
      </div>
    </div>
  );
}

function SeekRipple({ side, amount, k }) {
  const fwd = side === 'forward';
  return (
    <div key={k} style={{ position: 'absolute', top: 0, bottom: 0, [fwd ? 'right' : 'left']: 0, width: '38%', zIndex: 6, pointerEvents: 'none', overflow: 'hidden',
      borderRadius: fwd ? '50% 0 0 50% / 50% 0 0 50%' : '0 50% 50% 0 / 0 50% 50% 0', background: 'rgba(255,255,255,.10)', animation: 'smFade .7s ease forwards' }}>
      <span style={{ position: 'absolute', top: '50%', [fwd ? 'left' : 'right']: '40%', width: 120, height: 120, margin: '-60px', borderRadius: '50%', background: 'rgba(255,255,255,.25)', animation: 'smRipple .55s ease-out forwards' }} />
      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <div style={{ display: 'flex', flexDirection: fwd ? 'row' : 'row-reverse' }}>
          {[0, 1, 2].map(i => (
            <svg key={i} width="16" height="18" viewBox="0 0 16 18" style={{ animation: `smChev .6s ease ${i * .1}s both` }}>
              <path d={fwd ? 'M2 1 L14 9 L2 17Z' : 'M14 1 L2 9 L14 17Z'} fill="#fff" />
            </svg>
          ))}
        </div>
        <span style={{ color: '#fff', fontWeight: 800, fontSize: '.8rem', textShadow: '0 1px 6px rgba(0,0,0,.6)' }}>{fwd ? '+' : '−'}{amount} seconds</span>
      </div>
    </div>
  );
}

const PLAYER_CSS = `@keyframes spin{to{transform:rotate(360deg)}}
@keyframes smEq{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}
@keyframes smSweep{from{background-position:100% 0}to{background-position:-150% 0}}
@keyframes smKen{from{transform:scale(1)}to{transform:scale(1.12) translate(2%,1%)}}
@keyframes smRipple{from{transform:scale(.2);opacity:.9}to{transform:scale(3.2);opacity:0}}
@keyframes smChev{0%{opacity:.15}50%{opacity:1}100%{opacity:.15}}
@keyframes smFade{0%,70%{opacity:1}100%{opacity:0}}`;

function ShowminePlayer({ url, streamType, title, onBack, movieId, episodeId, backdrop, intro, creditsStart, nextEpisode, onNext }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const containerRef = useRef(null);
  const controlsTimer = useRef(null);
  const touchStartRef = useRef(null);
  const dataTrackRef = useRef({ bytesEstimate: 0, lastSentBytes: 0, lastMidroll: 0 });
  const [sessionDataUsed, setSessionDataUsed] = useState(0);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const iosShell = isIOSShell();
  const [rot, setRot] = useState(false); // iPhone shell is portrait-locked: fake landscape by rotating the player 90deg
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const f = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', f); window.addEventListener('orientationchange', f);
    return () => { window.removeEventListener('resize', f); window.removeEventListener('orientationchange', f); document.body.style.overflow = ''; };
  }, []);
  const pt = (t) => rot ? { x: t.clientY, y: window.innerWidth - t.clientX } : { x: t.clientX, y: t.clientY };
  const [showControls, setShowControls] = useState(true);
  const [loading, setLoading] = useState(true);
  const [skip, setSkip] = useState(null); // { side, amount, k }
  const skipTimer = useRef(null);
  const tapRef = useRef({ t: 0, side: null, timer: null });
  const lastTouchAt = useRef(0);
  const ctrlRef = useRef(true); // mirrors showControls so timers never read stale state
  const setCtrl = (v) => { ctrlRef.current = v; setShowControls(v); };
  const [showVolume, setShowVolume] = useState(false);
  const [showBrightness, setShowBrightness] = useState(false);
  const [brightness, setBrightness] = useState(1);
  const [quality, setQuality] = useState('Auto');
  const [showQuality, setShowQuality] = useState(false);
  const [levels, setLevels] = useState([]);
  const [error, setError] = useState('');
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  const subs = useSubtitles(videoRef, movieId, episodeId);
  const [nextCancelled, setNextCancelled] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;
  const changeSpeed = (s) => { speedRef.current = s; setSpeed(s); if (videoRef.current) videoRef.current.playbackRate = s; };

  // Boot player
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !url) return;
    if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
    setLoading(true);
    setError('');
    plog({ t: 'boot', url, streamType, mse: Hls.isSupported(), cap: !!window.Capacitor });

    if (streamType === 'hls') {
      const isCapacitor = !!(window.Capacitor?.isNativePlatform?.() || window.location.protocol === 'capacitor:' || window.Android);
      if (isCapacitor && !Hls.isSupported()) {
        // No MSE in this WebView: fall back to its native HLS
        vid.src = url;
        vid.load();
        vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); });
      } else if (Hls.isSupported()) {
        const hls = new Hls({ startLevel: -1, enableWorker: true, capLevelToPlayerSize: true, maxBufferLength: 30 });
        hls.loadSource(url);
        hls.attachMedia(vid);
        hls.on(Hls.Events.MANIFEST_PARSED, (e, data) => {
          const levelList = data.levels.map((l, i) => ({ id: i, label: l.height + 'p' }));
          setLevels(levelList);
          const savedPref = window.__showmineQualityPref || { quality_preference: 'auto', data_saver: false };
          const qualityMap = { '360p': 360, '480p': 480, '720p': 720, '1080p': 1080, '4k': 2160 };
          let targetHeight = null;
          if (savedPref.data_saver) {
            targetHeight = 360;
          } else if (savedPref.quality_preference && savedPref.quality_preference !== 'auto') {
            targetHeight = qualityMap[savedPref.quality_preference];
          }
          if (targetHeight) {
            let bestIdx = -1, bestDiff = Infinity;
            data.levels.forEach((l, i) => {
              const diff = Math.abs(l.height - targetHeight);
              if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
            });
            if (bestIdx >= 0) {
              hls.currentLevel = bestIdx;
              setQuality(data.levels[bestIdx].height + 'p');
              window.__showmineCurrentQuality = data.levels[bestIdx].height + 'p';
            }
          }
          vid.play().catch(() => {});
        });
        hls.on(Hls.Events.ERROR, (e, d) => {
          plog({ t: 'hls_error', type: d.type, details: d.details, fatal: d.fatal, status: d.response && d.response.code, url });
          if (d.fatal) {
            // iPhone shell: same fallback as the old PHP site (Apple's native HLS), instead of an error
            if ((isIOSShell() || isCapacitor) && vid.canPlayType('application/vnd.apple.mpegurl')) {
              try { hls.destroy(); } catch (e2) {}
              hlsRef.current = null; vid.src = url; vid.load(); vid.play().catch(() => {});
            } else setError('Stream error. Please try again.');
          }
        });
        hlsRef.current = hls;
      } else {
        // Fallback: native HLS (Safari/iOS) or just try
        vid.src = url;
        vid.load();
        vid.play().catch(() => {});
      }
    } else {
      vid.src = url;
      vid.load();
      vid.play().catch(() => {});
    }

    return () => { if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; } };
  }, [url, streamType]);

  // Fetch user data saver / quality preference once
  useEffect(() => {
    client.get('/data_usage.php?action=summary')
      .then(res => {
        if (res.data.ok) {
          window.__showmineQualityPref = {
            data_saver: res.data.data_saver,
            quality_preference: res.data.quality_preference,
          };
        }
      })
      .catch(() => {});
  }, []);

  // Track approximate data usage during playback
  useEffect(() => {
    if (!movieId) return;
    const KB_PER_SEC = { '360p': 0.12, '480p': 0.2, '720p': 0.37, '1080p': 0.75, '4k': 1.5 };
    const interval = setInterval(() => {
      const vid = videoRef.current;
      if (!vid || vid.paused) return;
      const q = window.__showmineQualityPref?.data_saver ? '360p' : (window.__showmineCurrentQuality || '480p');
      const rate = KB_PER_SEC[q] || 0.2;
      const addedBytes = rate * 1024 * 1024 * 5;
      dataTrackRef.current.bytesEstimate += addedBytes;
      setSessionDataUsed(dataTrackRef.current.bytesEstimate);

      if (dataTrackRef.current.bytesEstimate - dataTrackRef.current.lastSentBytes > 1024 * 1024) {
        const toSend = Math.round(dataTrackRef.current.bytesEstimate);
        client.post('/data_usage.php?action=track', {
          movie_id: movieId,
          bytes: toSend,
          quality: q,
          completed: 0,
        }).catch(() => {});
        dataTrackRef.current.lastSentBytes = dataTrackRef.current.bytesEstimate;
      }
      const playedSeconds = dataTrackRef.current.bytesEstimate / (0.2 * 1024 * 1024) * 5;
      if (playedSeconds - dataTrackRef.current.lastMidroll >= 1200 && !adBreakRef.current) {
        dataTrackRef.current.lastMidroll = playedSeconds;
        adBreakRef.current = true;
        const vid2 = videoRef.current;
        const wasPlaying = vid2 && !vid2.paused;
        runAdBreak('midroll', playVideoRef.current).then((shown) => {
          adBreakRef.current = false;
          const vid3 = videoRef.current;
          if (shown && vid3 && wasPlaying) vid3.play().catch(() => {});
        });
        if (vid2) vid2.pause();
      }
    }, 5000);
    return () => {
      clearInterval(interval);
      if (dataTrackRef.current.bytesEstimate > 0) {
        client.post('/data_usage.php?action=track', {
          movie_id: movieId,
          bytes: Math.round(dataTrackRef.current.bytesEstimate),
          quality: window.__showmineCurrentQuality || '480p',
          completed: 0,
        }).catch(() => {});
      }
    };
  }, [movieId]);

  // Video events
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => setCurrentTime(vid.currentTime);
    const onMeta = () => { setDuration(vid.duration); setLoading(false); vid.playbackRate = speedRef.current; };
    const onWait = () => setLoading(true);
    const onCanPlay = () => setLoading(false);
    vid.addEventListener('play', onPlay);
    vid.addEventListener('pause', onPause);
    vid.addEventListener('timeupdate', onTime);
    vid.addEventListener('loadedmetadata', onMeta);
    vid.addEventListener('waiting', onWait);
    vid.addEventListener('canplay', onCanPlay);
    return () => {
      vid.removeEventListener('play', onPlay);
      vid.removeEventListener('pause', onPause);
      vid.removeEventListener('timeupdate', onTime);
      vid.removeEventListener('loadedmetadata', onMeta);
      vid.removeEventListener('waiting', onWait);
      vid.removeEventListener('canplay', onCanPlay);
    };
  }, []);

  // Intro / next-episode markers
  const introStart = intro?.start ?? 0;
  const introEnd = intro?.end ?? 0;
  const showSkipIntro = introEnd > 0 && currentTime >= introStart && currentTime < introEnd - 1;
  const nextAt = creditsStart > 0 ? creditsStart : (duration > 120 ? duration - 15 : Infinity);
  const inNextZone = !!nextEpisode && !nextCancelled && duration > 0 && currentTime >= nextAt;

  useEffect(() => { setNextCancelled(false); setCountdown(null); }, [episodeId]);

  useEffect(() => {
    if (!inNextZone) { setCountdown(null); return; }
    setCountdown(c => (c == null ? 10 : c));
    const t = setInterval(() => {
      if (videoRef.current?.paused) return;
      setCountdown(c => (c == null ? 10 : Math.max(0, c - 0.25)));
    }, 250);
    return () => clearInterval(t);
  }, [inNextZone]);

  useEffect(() => {
    if (countdown === 0) { setCountdown(null); onNextRef.current?.(); }
  }, [countdown]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const onEnd = () => { if (nextEpisode && !nextCancelled) onNextRef.current?.(); };
    vid.addEventListener('ended', onEnd);
    return () => vid.removeEventListener('ended', onEnd);
  }, [nextEpisode, nextCancelled]);

  // Kids Mode screen time: count watched minutes and stop playback at the limit / bedtime.
  const { active: kidsActive } = useKids();
  const [kidsBlock, setKidsBlock] = useState(null);
  useEffect(() => {
    if (!kidsActive) return undefined;
    let secs = 0;
    const check = (time) => {
      const why = blockedReason(time);
      if (why) { videoRef.current?.pause(); setKidsBlock(why); }
    };
    kidsApi.home().then(r => r.ok && check(r.time)).catch(() => {});
    const t = setInterval(() => {
      const vid = videoRef.current;
      if (vid && !vid.paused) secs += 5;
      if (secs >= 60) {
        const send = secs; secs = 0;
        kidsApi.tick(send).then(r => r.ok && check(r.time)).catch(() => {});
      }
    }, 5000);
    return () => { clearInterval(t); if (secs >= 10) kidsApi.tick(secs).catch(() => {}); };
  }, [kidsActive]);

  // Resume where the viewer stopped, and save progress every 15s / on pause / on leave.
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !movieId) return;
    let resumed = false;
    let lastSaved = 0;
    const save = () => {
      const pos = Math.floor(vid.currentTime || 0);
      const total = Math.floor(vid.duration || 0);
      if (!total || !isFinite(total) || pos < 5 || Math.abs(pos - lastSaved) < 5) return;
      lastSaved = pos;
      progressApi.save(movieId, episodeId, pos, total).catch(() => {});
    };
    const onMeta = () => {
      if (resumed) return;
      resumed = true;
      progressApi.get(movieId, episodeId).then((r) => {
        const d = vid.duration || 0;
        if (r?.ok && r.progress > 30 && (!d || r.progress < d - 60)) vid.currentTime = r.progress;
      }).catch(() => {});
    };
    const timer = setInterval(() => { if (!vid.paused) save(); }, 15000);
    vid.addEventListener('loadedmetadata', onMeta);
    vid.addEventListener('pause', save);
    vid.addEventListener('ended', save);
    if (vid.readyState >= 1) onMeta();
    return () => {
      clearInterval(timer);
      save();
      vid.removeEventListener('loadedmetadata', onMeta);
      vid.removeEventListener('pause', save);
      vid.removeEventListener('ended', save);
    };
  }, [movieId, episodeId, url]);

  const armHide = useCallback(() => {
    clearTimeout(controlsTimer.current);
    controlsTimer.current = setTimeout(() => {
      const v = videoRef.current;
      if (v && v.paused) return; // keep controls up while paused
      ctrlRef.current = false; setShowControls(false);
    }, 4000);
  }, []);
  const showControlsTemp = useCallback(() => {
    ctrlRef.current = true; setShowControls(true);
    armHide();
  }, [armHide]);

  // Play/pause button: always acts (it used to be swallowed by the touch guard below).
  const togglePlayNow = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) { vid.play().catch(() => {}); } else { vid.pause(); }
    showControlsTemp();
  };
  // Click on the picture itself: touch taps are handled in onTouchEnd, so ignore the synthesized click.
  const togglePlay = () => {
    if (Date.now() - lastTouchAt.current < 700) return;
    togglePlayNow();
  };

  // TV remote / keyboard: play-pause, seek, show controls (spatial focus takes over once controls are up)
  const tvApi = useRef({});
  tvApi.current = { togglePlayNow, seek: (s) => seek(s), showControlsTemp };
  useEffect(() => {
    const h = (e) => {
      if (document.querySelector('[data-tv-ad]')) return false;      // an ad is playing: don't touch the film behind it
      const v = videoRef.current; if (!v) return false;
      const a = tvApi.current, k = e.key, shown = ctrlRef.current;
      if (k === 'MediaPlayPause' || k === 'MediaPlay' || k === 'MediaPause') { a.togglePlayNow(); return true; }
      if (k === 'MediaFastForward') { a.seek(30); return true; }
      if (k === 'MediaRewind') { a.seek(-30); return true; }
      if (!shown) {
        if (k === 'ArrowLeft') { a.seek(-10); return true; }
        if (k === 'ArrowRight') { a.seek(10); return true; }
        if (k === 'Enter' || k === ' ') { a.togglePlayNow(); return true; }
        if (k === 'ArrowUp' || k === 'ArrowDown') { a.showControlsTemp(); return true; }
        return false;
      }
      a.showControlsTemp();       // keep the controls up while navigating them
      return false;
    };
    window.__tvPlayer = {
      handle: h,
      seek: (n) => tvApi.current.seek(n),
      back: () => { if (ctrlRef.current && videoRef.current && !videoRef.current.paused) { ctrlRef.current = false; setShowControls(false); return true; } return false; },
    };
    return () => { if (window.__tvPlayer?.handle === h) delete window.__tvPlayer; };
  }, []);

  const seek = (secs) => {
    const vid = videoRef.current;
    if (!vid) return;
    const d = isFinite(vid.duration) ? vid.duration : vid.currentTime + Math.abs(secs);
    vid.currentTime = Math.max(0, Math.min(d, vid.currentTime + secs));
    const side = secs > 0 ? 'forward' : 'backward';
    setSkip(prev => ({ side, amount: (prev && prev.side === side ? prev.amount : 0) + Math.abs(secs), k: Date.now() }));
    clearTimeout(skipTimer.current);
    skipTimer.current = setTimeout(() => setSkip(null), 750);
  };

  const toggleFullscreen = () => {
    if (iosShell) {
      const next = !rot; setRot(next); setFullscreen(next);
      document.body.style.overflow = next ? 'hidden' : '';
      return;
    }
    const el = containerRef.current;
    if (!document.fullscreenElement) {
      el?.requestFullscreen?.() || el?.webkitRequestFullscreen?.();
      setFullscreen(true);
    } else {
      document.exitFullscreen?.() || document.webkitExitFullscreen?.();
      setFullscreen(false);
    }
  };

  const nativeFullscreen = () => { const v = videoRef.current; try { v?.webkitEnterFullscreen?.(); } catch (e) {} };

  const formatTime = (s) => {
    if (!s || isNaN(s)) return '0:00';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    return h > 0
      ? `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`
      : `${m}:${String(sec).padStart(2,'0')}`;
  };

  const onTouchStart = (e) => {
    lastTouchAt.current = Date.now();
    // Buttons and the seek bar handle their own touches.
    if (e.target.closest?.('button,input,[data-noseek]')) { touchStartRef.current = null; if (ctrlRef.current) armHide(); return; }
    touchStartRef.current = {
      x: pt(e.touches[0]).x,
      y: pt(e.touches[0]).y,
      time: Date.now(),
      width: containerRef.current?.offsetWidth || 300,
    };
  };

  // Double-tap the left/right of the picture to jump 10s (keep tapping to add more).
  // A single tap shows or hides the controls; double-tap in the middle plays/pauses.
  const handleTap = (fx) => {
    const now = Date.now();
    const zone = fx < 0.4 ? 'backward' : fx > 0.6 ? 'forward' : 'middle';
    const tap = tapRef.current;
    const seeking = skip && skip.side === zone && now - tap.t < 900;
    if ((now - tap.t < 300 && tap.side === zone) || seeking) {
      clearTimeout(tap.timer);
      tap.t = now; tap.side = zone;
      if (zone === 'middle') {
        const vid = videoRef.current;
        tapHaptic('medium');
        if (vid) { if (vid.paused) vid.play().catch(() => {}); else vid.pause(); }
        showControlsTemp();
      } else {
        setCtrl(false);
        tapHaptic('medium');
        seek(zone === 'forward' ? 10 : -10);
      }
      return;
    }
    tap.t = now; tap.side = zone;
    clearTimeout(tap.timer);
    tap.timer = setTimeout(() => {
      if (ctrlRef.current) { clearTimeout(controlsTimer.current); setCtrl(false); }
      else showControlsTemp();
    }, 250);
  };

  const onTouchEnd = (e) => {
    lastTouchAt.current = Date.now();
    if (!touchStartRef.current) return;
    const { x, y, time, width } = touchStartRef.current;
    const dx = pt(e.changedTouches[0]).x - x;
    const dy = pt(e.changedTouches[0]).y - y;
    const dt = Date.now() - time;
    const isLeft = x < width / 2;

    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40 && dt < 300) {
      seek(dx > 0 ? 10 : -10);
      return;
    }

    if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) {
      const delta = dy / 200;
      if (isLeft) {
        const newB = Math.max(0.1, Math.min(1, brightness - delta));
        setBrightness(newB);
        setShowBrightness(true);
        setTimeout(() => setShowBrightness(false), 1500);
      } else {
        const vid = videoRef.current;
        if (vid) {
          const newV = Math.max(0, Math.min(1, volume - delta));
          vid.volume = newV;
          setVolume(newV);
          setShowVolume(true);
          setTimeout(() => setShowVolume(false), 1500);
        }
      }
      return;
    }

    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) handleTap(x / width);
    touchStartRef.current = null;
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative', width: '100%', background: '#000',
        aspectRatio: '16/9', maxHeight: '82vh', overflow: 'hidden',
        ...(rot ? { position: 'fixed', top: 0, left: vp.w, width: vp.h, height: vp.w, aspectRatio: 'auto', maxHeight: 'none', transformOrigin: 'top left', transform: 'rotate(90deg)', zIndex: 9999 } : null),
        filter: `brightness(${brightness})`,
        userSelect: 'none', touchAction: 'none'
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onMouseMove={() => { if (Date.now() - lastTouchAt.current > 1500) showControlsTemp(); }}
      onClick={togglePlay}
    >
      {kidsBlock && createPortal(<div onClick={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()} onTouchEnd={e => e.stopPropagation()}><KidsTimeGate reason={kidsBlock} onExtended={(t) => { if (!blockedReason(t)) { setKidsBlock(null); setTimeout(() => videoRef.current?.play().catch(() => {}), 300); } }} /></div>, document.body)}
      <video
        ref={videoRef}
        playsInline
        poster={BLANK_POSTER}
        controlsList="nodownload noremoteplayback"
        onContextMenu={e => e.preventDefault()}
        onError={(e) => { const m = e.currentTarget.error; plog({ t: 'video_error', code: m && m.code, msg: m && m.message, url, streamType, movieId, episodeId }); setError('Playback error' + (m ? ' (' + m.code + ')' : '') + '. Please try again.'); }}
        onLoadedMetadata={(e) => plog({ t: 'loadedmetadata', w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight, dur: e.currentTarget.duration, url })}
        onPlaying={() => plog({ t: 'playing', url })}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
      />

      {rot && (
        <button aria-label="Exit full screen" onClick={(e) => { e.stopPropagation(); toggleFullscreen(); }} onTouchStart={e => e.stopPropagation()} onTouchEnd={e => e.stopPropagation()}
          style={{ position: 'absolute', top: 10, right: 'max(env(safe-area-inset-bottom), 24px)', zIndex: 10, background: 'rgba(0,0,0,.55)', border: '1px solid rgba(255,255,255,.5)', color: '#fff', borderRadius: 18, padding: '7px 14px', fontSize: '.8rem', fontWeight: 700 }}>
          ✕ Exit
        </button>
      )}

      {loading && !error && <PlayerLoader backdrop={backdrop} title={currentTime > 0 ? null : title} />}

      {error && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12, zIndex: 5 }}>
          <p style={{ color: 'rgba(255,255,255,.6)', fontSize: '.9rem' }}>{error}</p>
        </div>
      )}

      {skip && <SeekRipple side={skip.side} amount={skip.amount} k={skip.k} />}
      {showSkipIntro && !kidsBlock && <SkipIntro raised={showControls} onSkip={() => { const v = videoRef.current; if (v) v.currentTime = introEnd; }} />}
      {countdown != null && nextEpisode && (
        <NextEpisodeCard next={nextEpisode} seconds={countdown} total={10} raised={showControls}
          onPlay={() => { setCountdown(null); onNext?.(); }}
          onCancel={() => { setNextCancelled(true); setCountdown(null); }} />
      )}

      {showVolume && (
        <div style={{ position: 'absolute', right: '10%', top: '50%', transform: 'translateY(-50%)', zIndex: 6, background: 'rgba(0,0,0,.6)', borderRadius: 12, padding: '12px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07"/></svg>
          <div style={{ height: 80, width: 4, background: 'rgba(255,255,255,.2)', borderRadius: 2, position: 'relative' }}>
            <div style={{ position: 'absolute', bottom: 0, width: '100%', background: '#e50914', borderRadius: 2, height: `${volume * 100}%` }} />
          </div>
          <span style={{ color: '#fff', fontSize: '.7rem', fontWeight: 700 }}>{Math.round(volume * 100)}%</span>
        </div>
      )}

      {showBrightness && (
        <div style={{ position: 'absolute', left: '10%', top: '50%', transform: 'translateY(-50%)', zIndex: 6, background: 'rgba(0,0,0,.6)', borderRadius: 12, padding: '12px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
            <circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/>
            <line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
          </svg>
          <div style={{ height: 80, width: 4, background: 'rgba(255,255,255,.2)', borderRadius: 2, position: 'relative' }}>
            <div style={{ position: 'absolute', bottom: 0, width: '100%', background: '#e50914', borderRadius: 2, height: `${brightness * 100}%` }} />
          </div>
          <span style={{ color: '#fff', fontSize: '.7rem', fontWeight: 700 }}>{Math.round(brightness * 100)}%</span>
        </div>
      )}

      <div style={{ position: 'absolute', inset: 0, zIndex: 4, opacity: showControls ? 1 : 0, transition: 'opacity .25s', pointerEvents: showControls ? 'all' : 'none', background: showControls ? 'linear-gradient(to top, rgba(0,0,0,.85) 0%, transparent 30%, transparent 70%, rgba(0,0,0,.6) 100%)' : 'none' }}>
        <div style={{ position: 'absolute', top: 0, left: rot ? 'max(env(safe-area-inset-top), 24px)' : 0, right: rot ? 'max(env(safe-area-inset-bottom), 24px)' : 0, padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button onClick={(e) => { e.stopPropagation(); if (rot) { toggleFullscreen(); } else onBack?.(); }} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: 4 }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '.95rem', fontWeight: 700, color: '#fff' }}>{title}</span>
          </div>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '.8rem', fontWeight: 900, letterSpacing: '.1em', color: '#e50914', opacity: .85, display: rot ? 'none' : 'block' }}>SHOWMINE</div>
        </div>

        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', display: 'flex', alignItems: 'center', gap: 40 }} onClick={e => e.stopPropagation()}>
          <button onClick={() => seek(-10)} style={{ background: 'rgba(0,0,0,.3)', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: '50%', width: 48, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="white"><path d="M12.5 3C7.81 3 4 6.81 4 11.5S7.81 20 12.5 20c4.69 0 8.5-3.81 8.5-8.5 0-.34-.02-.68-.06-1.01l1.77-1.77C23.19 9.9 23.5 10.68 23.5 11.5 23.5 17.3 18.8 22 13 22S2.5 17.3 2.5 11.5 7.2 1 13 1c2.4 0 4.6.85 6.33 2.26L17.5 5.09A8.46 8.46 0 0012.5 3z"/><text x="7" y="15" fill="white" fontSize="6" fontWeight="bold">10</text></svg>
          </button>
          <button data-tv-autofocus onClick={togglePlayNow} style={{ background: 'rgba(229,9,20,.9)', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: '50%', width: 64, height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 20px rgba(229,9,20,.5)' }}>
            {playing
              ? <svg width="26" height="26" viewBox="0 0 24 24" fill="white"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
              : <svg width="26" height="26" viewBox="0 0 24 24" fill="white"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            }
          </button>
          <button onClick={() => seek(10)} style={{ background: 'rgba(0,0,0,.3)', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: '50%', width: 48, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="white"><path d="M11.5 3C16.19 3 20 6.81 20 11.5S16.19 20 11.5 20C6.81 20 3 16.19 3 11.5c0-.34.02-.68.06-1.01L1.29 8.72C.81 9.9.5 10.68.5 11.5.5 17.3 5.2 22 11 22s10.5-4.7 10.5-10.5S16.8 1 11 1c-2.4 0-4.6.85-6.33 2.26L6.5 5.09A8.46 8.46 0 0111.5 3z"/><text x="7" y="15" fill="white" fontSize="6" fontWeight="bold">10</text></svg>
          </button>
        </div>

        <div data-noseek style={{ position: 'absolute', bottom: rot ? 'max(env(safe-area-inset-left), 10px)' : 0, left: rot ? 'max(env(safe-area-inset-top), 24px)' : 0, right: rot ? 'max(env(safe-area-inset-bottom), 24px)' : 0, padding: '0 16px 14px' }} onClick={e => e.stopPropagation()}>
          <div style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: '.7rem', color: 'rgba(255,255,255,.8)', fontWeight: 600 }}>{formatTime(currentTime)}</span>
              <span style={{ fontSize: '.7rem', color: 'rgba(255,255,255,.4)', fontWeight: 600 }}>{formatTime(duration)}</span>
            </div>
            <div data-tv-seek style={{ height: 4, background: 'rgba(255,255,255,.2)', borderRadius: 2, cursor: 'pointer', position: 'relative' }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = rot ? (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width;
                const vid = videoRef.current;
                if (vid) vid.currentTime = pct * vid.duration;
              }}>
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${progress}%`, background: '#e50914', borderRadius: 2, transition: 'width .1s' }} />
              <div style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', left: `${progress}%`, marginLeft: -6, width: 12, height: 12, borderRadius: '50%', background: '#e50914', boxShadow: '0 0 6px rgba(229,9,20,.8)' }} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <button onClick={() => { const vid = videoRef.current; if (vid) { vid.muted = !vid.muted; setMuted(!muted); } }} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex' }}>
                {muted || volume === 0
                  ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
                  : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07"/></svg>
                }
              </button>
              <input type="range" min="0" max="1" step="0.05" value={volume}
                onChange={(e) => { const v = parseFloat(e.target.value); setVolume(v); if (videoRef.current) videoRef.current.volume = v; }}
                style={{ width: 70, accentColor: '#e50914', cursor: 'pointer' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {sessionDataUsed > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 6, padding: '3px 8px', fontSize: '.65rem', color: 'rgba(255,255,255,.6)', fontWeight: 600 }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
                  {(sessionDataUsed / (1024*1024)).toFixed(1)} MB
                </div>
              )}
              {nextEpisode && (
                <button aria-label="Next episode" onClick={() => onNext?.()} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20"/><rect x="17" y="4" width="2.5" height="16"/></svg>
                </button>
              )}
              <PlayerSettings speed={speed} onSpeed={changeSpeed} subs={subs} />
              {pipSupported() && (
                <button aria-label="Picture in picture" onClick={() => togglePiP(videoRef.current)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="8" height="6" rx="1" fill="currentColor"/></svg>
                </button>
              )}
              {levels.length > 0 && (
                <div style={{ position: 'relative' }}>
                  <button onClick={() => setShowQuality(q => !q)} style={{ background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.2)', color: '#fff', cursor: 'pointer', borderRadius: 6, padding: '3px 8px', fontSize: '.7rem', fontWeight: 700, fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: '.04em' }}>{quality}</button>
                  {showQuality && (
                    <div style={{ position: 'absolute', bottom: '100%', right: 0, marginBottom: 8, background: '#161616', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8, overflow: 'hidden', minWidth: 80 }}>
                      <button onClick={() => { if (hlsRef.current) hlsRef.current.currentLevel = -1; setQuality('Auto'); setShowQuality(false); window.__showmineCurrentQuality = 'auto'; }} style={{ display: 'block', width: '100%', padding: '8px 12px', background: quality === 'Auto' ? 'rgba(229,9,20,.15)' : 'none', border: 'none', color: quality === 'Auto' ? '#e50914' : '#fff', cursor: 'pointer', fontSize: '.78rem', textAlign: 'left' }}>Auto</button>
                      {levels.map(l => (
                        <button key={l.id} onClick={() => { if (hlsRef.current) hlsRef.current.currentLevel = l.id; setQuality(l.label); setShowQuality(false); window.__showmineCurrentQuality = l.label; }} style={{ display: 'block', width: '100%', padding: '8px 12px', background: quality === l.label ? 'rgba(229,9,20,.15)' : 'none', border: 'none', color: quality === l.label ? '#e50914' : '#fff', cursor: 'pointer', fontSize: '.78rem', textAlign: 'left' }}>{l.label}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {iosShell && <button onClick={nativeFullscreen} style={{ background: 'none', border: '1px solid rgba(255,255,255,.5)', borderRadius: 4, color: '#fff', fontSize: '.62rem', padding: '2px 5px', marginRight: 6 }}>iOS player</button>}
              <button onClick={toggleFullscreen} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex' }}>
                {fullscreen
                  ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3"/></svg>
                  : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>
                }
              </button>
            </div>
          </div>
        </div>
      </div>

      <style>{PLAYER_CSS + EXTRAS_CSS}</style>
    </div>
  );
}

// 
// AD PLAYER
// 
function AdPlayer({ ad, onFinish, movieId }) {
  const MAX_SECS = 60;   // ads can be up to 1 minute
  const SKIP_AT = 15;    // and can be skipped after 15 seconds
  const videoRef = useRef(null);
  const [timeLeft, setTimeLeft] = useState(MAX_SECS);
  const st = useRef({ started: false, done: false, sent: {}, tracked: false });
  const [elapsedS, setElapsedS] = useState(0);
  const [total, setTotal] = useState(MAX_SECS);
  const fire = (urls) => { (urls || []).forEach(u => { try { fetch(u, { mode: 'no-cors', keepalive: true }).catch(() => {}); } catch (e) { /* ignore */ } }); };
  const ev = (name) => { if (ad.source === 'vast' && !st.current.sent[name]) { st.current.sent[name] = true; fire(ad.tracking && ad.tracking[name]); } };

  const trackHouse = (completed) => {
    if (ad.source !== 'house' || st.current.tracked) return;
    st.current.tracked = true;
    const vid = videoRef.current;
    fetch(`${API_BASE}/ads.php?action=track`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ ad_id: ad.id, movie_id: movieId, secs: Math.floor(vid?.currentTime || 0), completed })
    }).catch(() => {});
  };
  const finish = (ok) => {
    if (st.current.done) return;
    st.current.done = true;
    if (ok === 'skip') { ev('skip'); trackHouse(false); onFinish(true); return; }
    if (ok) { ev('complete'); trackHouse(true); }
    onFinish(ok);
  };

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !ad.video_url) { finish(false); return; }
    let hls = null;
    if (/\.m3u8(\?|$)/.test(ad.video_url) && Hls.isSupported()) {
      hls = new Hls({ startLevel: -1, capLevelToPlayerSize: true });
      hls.loadSource(ad.video_url); hls.attachMedia(vid);
    } else { vid.src = ad.video_url; vid.load(); }
    const startTimer = setTimeout(() => { if (!st.current.started) finish(false); }, 8000); // never leave the viewer stuck on a dead ad
    vid.play().catch(() => { vid.muted = true; vid.play().catch(() => finish(false)); });

    const onPlaying = () => {
      if (st.current.started) return;
      st.current.started = true; clearTimeout(startTimer);
      if (ad.source === 'vast') { fire(ad.impressions); ev('start'); ev('creativeView'); }
    };
    const onTime = () => {
      const len = Math.min(MAX_SECS, vid.duration || MAX_SECS);
      setTotal(len); setElapsedS(vid.currentTime);
      setTimeLeft(Math.max(0, Math.ceil(len - vid.currentTime)));
      const f = vid.currentTime / len;
      if (f >= 0.25) ev('firstQuartile'); if (f >= 0.5) ev('midpoint'); if (f >= 0.75) ev('thirdQuartile');
      if (f >= 0.8) trackHouse(true);
      if (vid.currentTime >= len - 0.2 || vid.currentTime >= MAX_SECS) finish(true);
    };
    const onEnd = () => finish(true);
    const onErr = () => finish(false);
    vid.addEventListener('playing', onPlaying);
    vid.addEventListener('timeupdate', onTime);
    vid.addEventListener('ended', onEnd);
    vid.addEventListener('error', onErr);
    return () => {
      clearTimeout(startTimer);
      vid.removeEventListener('playing', onPlaying);
      vid.removeEventListener('timeupdate', onTime);
      vid.removeEventListener('ended', onEnd);
      vid.removeEventListener('error', onErr);
      if (hls) hls.destroy();
    };
  }, []);

  const onClick = () => { if (ad.source === 'vast') fire(ad.click_tracking); };
  const canSkip = elapsedS >= SKIP_AT;

  return (
    <div data-tv-ad data-tv-modal style={{ position: 'relative', width: '100%', aspectRatio: '16/9', maxHeight: '82vh', background: '#000' }}>
      <video ref={videoRef} playsInline poster={BLANK_POSTER}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
        onContextMenu={e => e.preventDefault()}
      />
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, background: 'rgba(0,0,0,.7)', padding: '8px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 10 }}>
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '.65rem', fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,.5)' }}>Advertisement</span>
        <span style={{ fontSize: '.72rem', color: 'rgba(255,255,255,.55)', fontWeight: 600 }}>{timeLeft}s</span>
      </div>
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: 'rgba(255,255,255,.15)', zIndex: 10 }}>
        <div style={{ height: '100%', background: '#e50914', width: `${Math.min(100, (elapsedS / total) * 100)}%`, transition: 'width .5s linear' }} />
      </div>
      {canSkip ? (
        <button data-tv-autofocus onClick={() => finish('skip')} style={{ position: 'absolute', bottom: 50, right: 16, zIndex: 11, background: 'rgba(0,0,0,.8)', border: '1px solid rgba(255,255,255,.3)', color: '#fff', padding: '8px 16px', borderRadius: 6, fontFamily: "'Barlow Condensed', sans-serif", fontSize: '.85rem', fontWeight: 800, letterSpacing: '.04em', cursor: 'pointer' }}>Skip Ad &rsaquo;</button>
      ) : (
        <div style={{ position: 'absolute', bottom: 50, right: 16, zIndex: 11, background: 'rgba(0,0,0,.7)', border: '1px solid rgba(255,255,255,.2)', color: 'rgba(255,255,255,.6)', padding: '8px 16px', borderRadius: 6, fontSize: '.82rem' }}>Skip in {Math.max(0, Math.ceil(SKIP_AT - elapsedS))}s</div>
      )}
      {ad.click_url && <a href={ad.click_url} onClick={onClick} target="_blank" rel="noopener noreferrer" style={{ position: 'absolute', inset: '40px 120px 90px 0', zIndex: 5, display: 'block' }} />}
    </div>
  );
}

// 
// WATCH PAGE
// 
export default function Watch() {
  const { slug } = useParams();
  const isNativeApp = !!(window.Capacitor?.isNativePlatform?.() || window.Android || /w2n/i.test(navigator.userAgent || ''));
  if (!isNativeApp) return (
    <div style={{ background: '#000', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', padding: '2rem', textAlign: 'center' }}>
      <img src='https://v2.showmine.ng/brand/logo.jpg' style={{ width: 80, height: 80, borderRadius: 16, marginBottom: '1.5rem' }} alt='Showmine TV' />
      <h2 style={{ fontSize: '1.8rem', fontWeight: 900, marginBottom: '.5rem' }}>Watch on the App</h2>
      <p style={{ color: 'rgba(255,255,255,.5)', fontSize: '.9rem', marginBottom: '2rem', maxWidth: 300 }}>Download the Showmine TV app for the best streaming experience.</p>
      <a href='https://play.google.com/store/apps/details?id=com.showminetventertainment.showminetv' target='_blank' rel='noopener noreferrer'
        style={{ background: '#e50914', color: '#fff', borderRadius: 10, padding: '14px 28px', fontSize: '1rem', fontWeight: 800, textDecoration: 'none' }}>
        Download App
      </a>
    </div>
  );
  const navigate = useNavigate();
  const { active: kidsMode } = useKids();
  useEffect(() => { setAdsBlocked(kidsMode); return () => setAdsBlocked(false); }, [kidsMode]);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [episodeUrl, setEpisodeUrl] = useState(null);
  const [episodeId, setEpisodeId] = useState(null);
  const [season, setSeason] = useState(null);
  const [likes, setLikes] = useState({ count: 0, liked: false });
  const [commentCount, setCommentCount] = useState(0);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [overlay, setOverlay] = useState(null);
  const [adLoading, setAdLoading] = useState(false);
  const adBreakRef = useRef(false);
  const overlayRef = useRef(null);
  const playVideoRef = useRef(null);
  // plays one video ad full-screen and resolves true if it actually played
  overlayRef.current = overlay;
  playVideoRef.current = (ad) => new Promise((res) => setOverlay({ ad, done: (ok) => { setOverlay(null); res(!!ok); } }));
  const [error, setError] = useState('');
  const [inWatchlist, setInWatchlist] = useState(false);

  useEffect(() => {
    setLoading(true);
    setPlaying(false);
    setData(null);
    setError('');
    setEpisodeUrl(null);
    setEpisodeId(null);
    setSeason(null);
    client.get(`/movies.php?action=watch&slug=${slug}`)
      .then(res => {
        if (res.data.ok) {
          setData(res.data);
          client.get(`/movies.php?action=watchlist_check&movie_id=${res.data.movie?.id}`)
            .then(r => { if (r.data.ok) setInWatchlist(r.data.in_watchlist); })
            .catch(() => {});
          social.comments('movie', res.data.movie?.id)
            .then(r => { if (r.ok) setCommentCount(r.total || 0); })
            .catch(() => {});
          social.likes('movie', res.data.movie?.id)
            .then(r => { if (r.ok) setLikes({ count: r.count, liked: r.liked }); })
            .catch(() => {});
        } else {
          setError(res.data.error || 'Movie not found');
        }
      })
      .catch(() => setError('Failed to load movie'))
      .finally(() => setLoading(false));

  }, [slug]);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '80vh', background: '#000' }}>
      <div style={{ width: 36, height: 36, border: '3px solid #1a1a1a', borderTop: '3px solid #e50914', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  if (error) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '80vh', flexDirection: 'column', gap: '1rem', textAlign: 'center', padding: '0 24px' }}>
      {error === 'kids_locked' && <IconBadge name="shieldCheck" size={64} color="#facc15" style={{ margin: '0 auto' }} />}
      <p style={{ color: 'rgba(255,255,255,.6)' }}>{error === 'kids_locked' ? 'This show isn’t available in Kids Mode.' : error}</p>
      <button onClick={() => navigate(kidsMode ? '/kids' : '/')} style={{ background: '#e50914', color: '#fff', border: 'none', borderRadius: 8, padding: '.75rem 1.5rem', cursor: 'pointer', fontWeight: 700 }}>{kidsMode ? 'Back to Kids' : 'Go Home'}</button>
    </div>
  );

  const { movie, access, play_url, stream_type, related } = data;
  const seasons = [...new Set((data.episodes || []).map(ep => Number(ep.season_number) || 1))].sort((a, b) => a - b);
  const currentSeason = season ?? seasons[0];
  const seasonEpisodes = (data.episodes || [])
    .filter(ep => (Number(ep.season_number) || 1) === currentSeason)
    .sort((a, b) => (Number(a.episode_number) || 0) - (Number(b.episode_number) || 0));
  const allEps = [...(data.episodes || [])].sort((a, b) =>
    ((Number(a.season_number) || 1) - (Number(b.season_number) || 1)) || ((Number(a.episode_number) || 0) - (Number(b.episode_number) || 0)));
  const epUrlOf = (ep) => ep && (ep.stream_720p || ep.stream_480p || ep.stream_360p || ep.stream_1080p);
  const curIdx = episodeId ? allEps.findIndex(e => e.id === episodeId) : (allEps.length && !episodeUrl ? 0 : -1);
  const curEp = curIdx >= 0 ? allEps[curIdx] : null;
  const nextEp = curIdx >= 0 ? allEps.slice(curIdx + 1).find(e => epUrlOf(e)) || null : null;
  const playEpisode = (ep) => {
    const u = epUrlOf(ep);
    if (!u) return;
    setEpisodeUrl(u); setEpisodeId(ep.id); setSeason(Number(ep.season_number) || 1); setPlaying(true);
  };
  const markers = curEp
    ? { intro: { start: curEp.intro_start, end: curEp.intro_end }, credits: curEp.credits_start }
    : { intro: { start: movie.intro_start, end: movie.intro_end }, credits: movie.credits_start };
  const ytId = stream_type === 'youtube' ? getYouTubeId(play_url) : '';
  const handlePlay = () => {
    if (adLoading) return;
    let started = false;
    const startPlay = () => { if (started) return; started = true; setAdLoading(false); setPlaying(true); };
    setAdLoading(true);
    runAdBreak('preroll', playVideoRef.current).then(startPlay, startPlay);
    setTimeout(() => { if (!started && !adBreakRef.current && !overlayRef.current) startPlay(); }, 20000); // never let a stuck ad block the movie
  };

  return (
    <div style={{ background: '#000', minHeight: '100vh' }}>
      {kidsMode && !playing && (
        <button onClick={() => navigate('/kids')} aria-label="Back to Kids" style={{
          position: 'fixed', top: 'calc(env(safe-area-inset-top) + 14px)', left: 14, zIndex: 50,
          display: 'flex', alignItems: 'center', gap: 6, padding: '9px 14px 9px 10px', borderRadius: 999,
          background: '#facc15', color: '#1a1033', border: 'none', fontWeight: 900, fontSize: '.85rem', cursor: 'pointer',
          boxShadow: '0 6px 20px rgba(0,0,0,.45)'
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="15 18 9 12 15 6"/></svg>
          Kids
        </button>
      )}

      {overlay && !playing ? (
        // Pre-roll: the ad takes the player's own spot at the top; the rest of the page stays visible below
        <div style={{ paddingTop: 'env(safe-area-inset-top)', background: '#000' }}>
          <AdPlayer ad={overlay.ad} movieId={data?.movie?.id} onFinish={overlay.done} />
        </div>
      ) : !playing ? (
        <WatchHero movie={movie} access={access} onPlay={handlePlay} onSubscribe={() => navigate('/subscribe')} onTrailer={() => setTrailerOpen(true)} />
      ) : stream_type === 'youtube' && ytId ? (
        <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', maxHeight: '82vh', background: '#000' }}>
          <iframe key={ytId}
            src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1&iv_load_policy=3`}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
          <div style={{ position: 'absolute', bottom: 0, right: 0, width: 220, height: 50, zIndex: 10 }} />
        </div>
      ) : (
        <ShowminePlayer
          url={episodeUrl || play_url}
          streamType={episodeUrl ? (episodeUrl.endsWith('.m3u8') ? 'hls' : 'mp4') : stream_type}
          title={movie.title}
          onBack={() => setPlaying(false)}
          movieId={movie.id}
          episodeId={episodeId}
          backdrop={movie.banner_image || movie.cover_image}
          intro={markers.intro}
          creditsStart={markers.credits || 0}
          nextEpisode={nextEp}
          onNext={nextEp ? () => playEpisode(nextEp) : undefined}
        />
      )}

      <div style={{ maxWidth: 960, padding: playing ? '1rem 20px 0' : '.6rem 20px 0' }}>
        {playing && <h1 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.6rem', fontWeight: 900, margin: '0 0 .8rem' }}>{movie.title}</h1>}
        {!kidsMode && (
          <WatchActions
            liked={likes.liked} likeCount={likes.count} inList={inWatchlist} commentCount={commentCount}
            onLike={async () => {
              setLikes(l => ({ liked: !l.liked, count: Math.max(0, l.count + (l.liked ? -1 : 1)) }));
              const r = await social.toggleLike('movie', movie.id).catch(() => null);
              if (r?.ok) setLikes({ count: r.count, liked: r.liked });
            }}
            onList={async () => {
              const action = inWatchlist ? 'watchlist_remove' : 'watchlist_add';
              setInWatchlist(w => !w);
              await client.post(`/movies.php?action=${action}`, { movie_id: movie.id }).catch(() => setInWatchlist(w => !w));
            }}
            onComments={() => setCommentsOpen(true)}
            onShare={() => shareMovie(movie)}
            download={movie.content_type === 'movie' ? { type: 'movie', id: movie.id, title: movie.title, durationMins: movie.duration_mins } : null}
          />
        )}
        <WatchInfo movie={movie} />
      </div>

      {data?.episodes?.length > 0 && (
        <div style={{ maxWidth: 960, padding: '1rem 20px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: '.75rem', flexWrap: 'wrap' }}>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1rem', fontWeight: 800 }}>Episodes</div>
            {seasons.length > 1 && (
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none' }}>
                {seasons.map(sn => (
                  <button key={sn} onClick={() => setSeason(sn)} style={{
                    padding: '.35rem .8rem', borderRadius: 16, cursor: 'pointer', whiteSpace: 'nowrap',
                    fontSize: '.75rem', fontWeight: 700,
                    background: sn === currentSeason ? '#e50914' : 'rgba(255,255,255,.06)',
                    color: '#fff', border: `1px solid ${sn === currentSeason ? '#e50914' : 'rgba(255,255,255,.1)'}`
                  }}>Season {sn}</button>
                ))}
              </div>
            )}
          </div>
          {seasonEpisodes.map(ep => (
            <div key={ep.id}
              onClick={() => {
                const url = ep.stream_720p || ep.stream_480p || ep.stream_360p || ep.stream_1080p;
                if (url) { setEpisodeUrl(url); setEpisodeId(ep.id); setPlaying(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }
              }}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10, marginBottom: 6, cursor: 'pointer', background: ep.id === episodeId ? 'rgba(229,9,20,.08)' : 'rgba(255,255,255,.03)', border: `1px solid ${ep.id === episodeId ? 'rgba(229,9,20,.3)' : 'rgba(255,255,255,.06)'}` }}>
              {ep.thumbnail
                ? <img src={ep.thumbnail} style={{ width: 80, height: 46, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} alt="" />
                : <div style={{ width: 80, height: 46, background: '#1a1a1a', borderRadius: 6, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,.3)', fontSize: '.7rem', fontWeight: 700 }}>EP {ep.episode_number}</div>
              }
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '.82rem', fontWeight: 700, color: 'rgba(255,255,255,.85)', marginBottom: 3 }}>E{ep.episode_number}: {ep.title}</div>
                <div style={{ fontSize: '.7rem', color: 'rgba(255,255,255,.3)' }}>{ep.duration_mins ? `${ep.duration_mins} min` : ''} {ep.air_date ? ` ${ep.air_date}` : ''}</div>
              </div>
              {!kidsMode && <EpisodeDownload id={ep.id} title={`${movie.title} · S${ep.season_number || 1} E${ep.episode_number}`} durationMins={ep.duration_mins} />}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ color: 'rgba(255,255,255,.3)', flexShrink: 0 }}><polygon points="5 3 19 12 5 21 5 3"/></svg>
            </div>
          ))}
        </div>
      )}

      {!kidsMode && (
        <div style={{ maxWidth: 960, padding: '1.2rem 20px 0' }}>
          <CommentsPreview count={commentCount} onOpen={() => setCommentsOpen(true)} />
        </div>
      )}
      {!kidsMode && <CommentSheet type="movie" id={movie.id} open={commentsOpen} onClose={() => setCommentsOpen(false)} onCount={setCommentCount} />}
      {trailerOpen && <TrailerModal url={movie.trailer_url} title={movie.title} onClose={() => setTrailerOpen(false)} />}

      {!kidsMode && related?.length > 0 && (
        <div style={{ marginTop: '1rem', paddingBottom: '2rem' }}>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1rem', fontWeight: 800, padding: '0 20px .5rem' }}>More Like This</div>
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '4px 20px 8px', scrollbarWidth: 'none' }}>
            {related.map(m => <MovieCard key={m.id} movie={m} />)}
          </div>
        </div>
      )}
      {adLoading && !overlay && !playing && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9990, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 36, height: 36, border: '3px solid rgba(255,255,255,.2)', borderTop: '3px solid #e50914', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
        </div>
      )}
      {overlay && playing && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: '100%' }}>
            <AdPlayer ad={overlay.ad} movieId={data?.movie?.id} onFinish={overlay.done} />
          </div>
        </div>
      )}
    </div>
  );
}



