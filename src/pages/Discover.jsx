import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';

const MOOD_EMOJI = { exciting: '🔥', laugh: '😂', suspense: '😱', romance: '❤️', emotional: '😢', short: '⏱️', surprise: '🎲' };
const EXAMPLES = ['Nigerian thriller after 2020', 'Funny movie under 2 hours', 'Romance with a happy ending'];

export function PosterGrid({ movies }) {
  const navigate = useNavigate();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
      {movies.map(m => (
        <div key={m.id} onClick={() => navigate(`/watch/${m.slug}`)} style={{ cursor: 'pointer' }}>
          <div style={{ position: 'relative', aspectRatio: '2/3', background: '#1c1c1c', borderRadius: 8, overflow: 'hidden' }}>
            {m.cover_image && <img src={m.cover_image} alt={m.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
            {!!Number(m.is_free) && <span style={{ position: 'absolute', top: 6, left: 6, background: 'rgba(34,197,94,.9)', color: '#fff', fontSize: '.55rem', fontWeight: 800, padding: '2px 6px', borderRadius: 4 }}>FREE</span>}
          </div>
          <div style={{ fontSize: '.74rem', fontWeight: 700, marginTop: 4, color: 'rgba(255,255,255,.88)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</div>
          <div style={{ fontSize: '.66rem', color: 'rgba(255,255,255,.45)' }}>
            {[m.release_year > 0 && m.release_year, Number(m.duration_mins) > 0 && `${m.duration_mins}m`].filter(Boolean).join(' · ')}
          </div>
        </div>
      ))}
    </div>
  );
}

const chip = (on) => ({ flexShrink: 0, padding: '8px 14px', borderRadius: 999, fontSize: '.8rem', fontWeight: 700, cursor: 'pointer',
  background: on ? '#e50914' : 'rgba(255,255,255,.07)', color: '#fff', border: `1px solid ${on ? '#e50914' : 'rgba(255,255,255,.12)'}` });

export default function Discover() {
  const [facets, setFacets] = useState(null);
  const [mood, setMood] = useState('');
  const [f, setF] = useState({ genre: '', country: '', decade: '', max_mins: '' });
  const [q, setQ] = useState('');
  const [data, setData] = useState({ movies: [], understood: [], padded: false });
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(false);
  const seq = useRef(0);

  useEffect(() => { client.get('/discover.php?action=facets').then(r => r.data.ok && setFacets(r.data)).catch(() => {}); }, []);

  const run = (url) => {
    const id = ++seq.current;
    setLoading(true); setStarted(true);
    client.get(url).then(r => { if (id === seq.current && r.data.ok) setData({ movies: r.data.movies || [], understood: r.data.understood || [], padded: !!(r.data.padded || r.data.relaxed) }); })
      .catch(() => {}).finally(() => { if (id === seq.current) setLoading(false); });
  };

  const find = (m = mood, fl = f) => {
    const p = new URLSearchParams({ action: 'find' });
    if (m) p.set('mood', m);
    Object.entries(fl).forEach(([k, v]) => v && p.set(k, v));
    run(`/discover.php?${p}`);
  };
  const ask = (text) => { const t = text.trim(); if (t) { setMood(''); run(`/discover.php?action=smart&q=${encodeURIComponent(t)}`); } };

  const pickMood = (id) => { setMood(id); setQ(''); find(id, f); };
  const setFilter = (k, v) => { const nf = { ...f, [k]: f[k] === v ? '' : v }; setF(nf); setQ(''); find(mood, nf); };
  const hasFilters = Object.values(f).some(Boolean);

  return (
    <div style={{ background: '#000', minHeight: '100vh', padding: '16px 16px 90px', color: '#fff' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 900, margin: '4px 0 2px' }}>Discover</h1>
      <p style={{ margin: '0 0 14px', color: 'rgba(255,255,255,.55)', fontSize: '.85rem' }}>Tell us what you feel like. We only show what's on Showmine.</p>

      <form onSubmit={e => { e.preventDefault(); ask(q); }} style={{ display: 'flex', gap: 8 }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. Nigerian thriller after 2020" enterKeyHint="search"
          style={{ flex: 1, minWidth: 0, padding: '13px 14px', background: '#16161a', border: '1px solid rgba(255,255,255,.12)', borderRadius: 12, color: '#fff', fontSize: '.95rem', outline: 'none', fontFamily: 'inherit' }} />
        <button type="submit" style={{ padding: '0 16px', borderRadius: 12, border: 'none', background: '#e50914', color: '#fff', fontWeight: 800, cursor: 'pointer' }}>Ask</button>
      </form>
      {!started && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          {EXAMPLES.map(x => <button key={x} onClick={() => { setQ(x); ask(x); }} style={{ ...chip(false), fontWeight: 600, fontSize: '.74rem', padding: '6px 11px' }}>{x}</button>)}
        </div>
      )}

      <div style={{ fontWeight: 800, margin: '20px 0 8px' }}>Find me something to watch</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(facets?.moods || []).map(m => <button key={m.id} onClick={() => pickMood(m.id)} style={chip(mood === m.id)}>{MOOD_EMOJI[m.id] || ''} {m.label}</button>)}
      </div>

      {facets && (
        <div style={{ marginTop: 18 }}>
          {[['genre', 'Genre', facets.genres], ['country', 'Country', facets.countries], ['decade', 'Decade', (facets.decades || []).sort((a, b) => b - a).map(d => `${d}s`)]].map(([k, label, list]) => (list || []).length > 0 && (
            <div key={k} style={{ marginBottom: 10 }}>
              <div style={{ fontSize: '.7rem', color: 'rgba(255,255,255,.45)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>{label}</div>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none' }}>
                {list.map(v => <button key={v} onClick={() => setFilter(k, v)} style={chip(f[k] === v)}>{v}</button>)}
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none' }}>
            {[[90, 'Under 90 min'], [120, 'Under 2 hrs']].map(([n, l]) => <button key={n} onClick={() => setFilter('max_mins', String(n))} style={chip(f.max_mins === String(n))}>{l}</button>)}
            {(hasFilters || mood) && <button onClick={() => { setF({ genre: '', country: '', decade: '', max_mins: '' }); setMood(''); setStarted(false); setData({ movies: [], understood: [], padded: false }); }} style={{ ...chip(false), background: 'none' }}>Reset</button>}
          </div>
        </div>
      )}

      {started && (
        <div style={{ marginTop: 22 }}>
          {data.understood.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
              <span style={{ fontSize: '.75rem', color: 'rgba(255,255,255,.5)' }}>Looking for</span>
              {data.understood.map(c => <span key={c} style={{ fontSize: '.74rem', fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(229,9,20,.15)', border: '1px solid rgba(229,9,20,.4)' }}>{c}</span>)}
            </div>
          )}
          {loading && <div style={{ color: 'rgba(255,255,255,.5)', padding: 20, textAlign: 'center' }}>Finding…</div>}
          {!loading && data.movies.length === 0 && <div style={{ color: 'rgba(255,255,255,.6)', padding: 20, textAlign: 'center' }}>Nothing matches yet. Try fewer words, or pick a mood above.</div>}
          {!loading && data.padded && data.movies.length > 0 && <div style={{ fontSize: '.78rem', color: 'rgba(255,255,255,.55)', marginBottom: 10 }}>Not many exact matches. Here are the closest picks on Showmine.</div>}
          {!loading && <PosterGrid movies={data.movies} />}
        </div>
      )}
    </div>
  );
}
