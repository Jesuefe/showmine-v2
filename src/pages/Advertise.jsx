import { useState, useEffect, useRef } from 'react';
import * as tus from 'tus-js-client';
import client from '../api/client';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PageHeader, Field, Button, Notice, heading } from '../components/ui';

const card = { background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.08)', borderRadius: 14, padding: 16, marginBottom: 14 };
const STATUS = {
  unpaid: ['Awaiting payment', '#f59e0b'], pending: ['In review', '#3b82f6'], approved: ['Approved', '#22c55e'],
  active: ['Live', '#22c55e'], paused: ['Paused', '#9ca3af'], completed: ['Completed', '#9ca3af'], rejected: ['Rejected', '#ef4444'],
};
const money = (n, c) => (c === 'USD' ? '$' : '₦') + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function Advertise() {
  const [tab, setTab] = useState('ads');
  const [ads, setAds] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [err, setErr] = useState('');
  const [payingId, setPayingId] = useState(0);

  const load = () => client.get('/advertise.php?action=list').then(r => setAds(r.data.ads || [])).catch(e => setErr(e.response?.data?.error || 'Could not load your ads'));
  useEffect(() => {
    load();
    client.get('/advertise.php?action=config').then(r => setCfg(r.data)).catch(() => {});
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const pay = async (id) => {
    setPayingId(id); setErr('');
    try {
      let pkg = '';
      if (Capacitor.isNativePlatform()) { try { pkg = (await App.getInfo()).id || ''; } catch { /* ignore */ } }
      const r = await client.post('/advertise.php?action=pay', { ad_id: id, pkg });
      window.location.href = r.data.url;
    } catch (e) { setErr(e.response?.data?.error || 'Could not open payment'); }
    setTimeout(() => setPayingId(0), 3000);
  };
  const del = async (id) => { await client.post('/advertise.php?action=delete', { ad_id: id }).catch(() => {}); load(); };

  return (
    <div style={{ background: '#000', minHeight: '100vh', color: '#fff', paddingBottom: 40 }}>
      <PageHeader title="Advertise on Showmine" />
      <div style={{ padding: '0 20px', maxWidth: 560, margin: '0 auto' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {[['ads', 'My ads'], ['new', 'New ad']].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} style={{ flex: 1, padding: '11px 0', borderRadius: 10, cursor: 'pointer', fontWeight: 700,
              background: tab === k ? '#e50914' : 'rgba(255,255,255,.06)', color: '#fff', border: 'none' }}>{l}</button>
          ))}
        </div>
        {err && <Notice kind="error">{err}</Notice>}

        {tab === 'ads' && (
          <>
            {ads === null && <p style={{ color: 'rgba(255,255,255,.5)' }}>Loading…</p>}
            {ads && ads.length === 0 && (
              <div style={{ ...card, textAlign: 'center' }}>
                <p style={{ color: 'rgba(255,255,255,.6)' }}>You haven't created an ad yet.</p>
                <Button onClick={() => setTab('new')}>Create your first ad</Button>
              </div>
            )}
            {ads && ads.map(a => {
              const [label, col] = STATUS[a.status] || [a.status, '#9ca3af'];
              const pct = a.target_views > 0 ? Math.min(100, Math.round(a.views_delivered / a.target_views * 100)) : 0;
              return (
                <div key={a.id} style={card}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ ...heading, fontSize: '1.1rem' }}>{a.title}</div>
                    <span style={{ fontSize: '.7rem', fontWeight: 700, color: col, border: `1px solid ${col}`, borderRadius: 20, padding: '3px 9px', whiteSpace: 'nowrap' }}>{label}</span>
                  </div>
                  <div style={{ color: 'rgba(255,255,255,.55)', fontSize: '.8rem', margin: '6px 0 10px' }}>
                    {a.target_regions} · {Number(a.views_delivered).toLocaleString()} / {Number(a.target_views).toLocaleString()} views · {money(a.total_budget, a.currency)}
                  </div>
                  {['active', 'approved', 'completed'].includes(a.status) && (
                    <div style={{ height: 6, background: 'rgba(255,255,255,.1)', borderRadius: 6, overflow: 'hidden' }}><div style={{ width: pct + '%', height: '100%', background: '#e50914' }} /></div>
                  )}
                  {a.status === 'pending' && <p style={{ fontSize: '.78rem', color: 'rgba(255,255,255,.55)', margin: 0 }}>Payment confirmed. We're reviewing your ad and it will go live once approved.</p>}
                  {a.status === 'rejected' && a.admin_note && <p style={{ fontSize: '.78rem', color: '#f87171', margin: 0 }}>{a.admin_note}</p>}
                  {a.status === 'unpaid' && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Button onClick={() => pay(a.id)} disabled={payingId === a.id}>{payingId === a.id ? 'Opening…' : 'Pay on web'}</Button>
                      <Button variant="ghost" onClick={() => del(a.id)}>Delete</Button>
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {tab === 'new' && <NewAd cfg={cfg} onCreated={(id) => { setTab('ads'); load().then(() => pay(id)); }} setErr={setErr} />}
      </div>
    </div>
  );
}

function NewAd({ cfg, onCreated, setErr }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [link, setLink] = useState('');
  const [sel, setSel] = useState(['NG']);
  const [views, setViews] = useState(10000);
  const [cur, setCur] = useState('NGN');
  const [tier, setTier] = useState(30);
  const [skip, setSkip] = useState(true);
  const [pct, setPct] = useState(0);
  const [busy, setBusy] = useState(false);
  const inp = useRef();

  const countries = cfg?.countries || [];
  const chosen = countries.filter(c => sel.includes(c.code));
  const base = chosen.length ? chosen.reduce((s, c) => s + (cur === 'NGN' ? c.cpv_ngn : c.cpv_usd), 0) / chosen.length : 0;
  const cpv = base * (tier === 60 ? 1.5 : tier === 90 ? 2 : 1) * (skip ? 1 : 1.3);
  const total = cpv * (Number(views) || 0);

  const pick = (f) => {
    if (!f) return;
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      if (v.duration > 122) { setErr('Ad video must be 2 minutes or less.'); return; }
      setErr(''); setFile(f);
    };
    v.onerror = () => setErr('That file could not be read as a video.');
    v.src = URL.createObjectURL(f);
  };

  const submit = async () => {
    setErr('');
    if (!file) return setErr('Choose your ad video first.');
    if (!title.trim()) return setErr('Give your ad a title.');
    if (!sel.length) return setErr('Choose at least one country.');
    if (Number(views) < 100) return setErr('Minimum 100 views.');
    setBusy(true); setPct(0);
    try {
      const s = (await client.post('/advertise.php?action=slot', { title })).data;
      if (!s.ok) throw new Error(s.error || 'Upload unavailable');
      await new Promise((resolve, reject) => {
        const up = new tus.Upload(file, {
          endpoint: 'https://video.bunnycdn.com/tusupload',
          retryDelays: [0, 3000, 5000, 10000],
          headers: { AuthorizationSignature: s.signature, AuthorizationExpire: String(s.expire), VideoId: s.guid, LibraryId: String(s.library) },
          metadata: { filetype: file.type || 'video/mp4', title },
          onError: reject,
          onProgress: (a, t) => setPct(Math.round(a / t * 100)),
          onSuccess: resolve,
        });
        up.start();
      });
      const r = (await client.post('/advertise.php?action=create', {
        guid: s.guid, title, click_url: link, countries: sel, target_views: Number(views), currency: cur, duration_tier: tier, skippable: skip,
      })).data;
      if (!r.ok) throw new Error(r.error);
      onCreated(r.ad_id);
    } catch (e) {
      setErr(e.response?.data?.error || e.message || 'Something went wrong. Try again.');
    }
    setBusy(false);
  };

  const chip = (on) => ({ padding: '8px 12px', borderRadius: 20, fontSize: '.8rem', cursor: 'pointer', border: '1px solid ' + (on ? '#e50914' : 'rgba(255,255,255,.15)'), background: on ? 'rgba(229,9,20,.15)' : 'transparent', color: '#fff' });

  return (
    <div>
      <div style={card}>
        <input ref={inp} type="file" accept="video/*" style={{ display: 'none' }} onChange={e => pick(e.target.files?.[0])} />
        <Button variant="ghost" onClick={() => inp.current?.click()} disabled={busy}>{file ? `✓ ${file.name}` : 'Choose ad video (max 2 min)'}</Button>
        <div style={{ height: 14 }} />
        <Field label="Ad title" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Summer sale" />
        <Field label="Link when viewers tap your ad (optional)" value={link} onChange={e => setLink(e.target.value)} placeholder="https://yourwebsite.com" />
      </div>
      <div style={card}>
        <div style={{ fontSize: '.72rem', color: 'rgba(255,255,255,.5)', fontWeight: 600, marginBottom: 8 }}>WHO SEES IT</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {countries.map(c => (
            <button key={c.code} type="button" style={chip(sel.includes(c.code))}
              onClick={() => setSel(s => s.includes(c.code) ? s.filter(x => x !== c.code) : [...s, c.code])}>{c.name}</button>
          ))}
        </div>
      </div>
      <div style={card}>
        <Field label="Number of views" type="number" min="100" step="100" value={views} onChange={e => setViews(e.target.value)} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {['NGN', 'USD'].map(c => <button key={c} type="button" style={chip(cur === c)} onClick={() => setCur(c)}>{c === 'NGN' ? '₦ Naira' : '$ Dollar'}</button>)}
          {[30, 60, 90].map(t => <button key={t} type="button" style={chip(tier === t)} onClick={() => setTier(t)}>{t}s</button>)}
          <button type="button" style={chip(skip)} onClick={() => setSkip(!skip)}>{skip ? 'Skippable' : 'Not skippable (+30%)'}</button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ color: 'rgba(255,255,255,.6)', fontSize: '.85rem' }}>Total</span>
          <span style={{ ...heading, fontSize: '1.7rem' }}>{money(total, cur)}</span>
        </div>
      </div>
      {busy && <div style={{ height: 6, background: 'rgba(255,255,255,.1)', borderRadius: 6, overflow: 'hidden', marginBottom: 12 }}><div style={{ width: pct + '%', height: '100%', background: '#e50914' }} /></div>}
      <Button onClick={submit} disabled={busy} style={{ width: '100%' }}>{busy ? (pct < 100 ? `Uploading ${pct}%…` : 'Saving…') : 'Continue to payment'}</Button>
      <p style={{ fontSize: '.75rem', color: 'rgba(255,255,255,.4)', textAlign: 'center', marginTop: 10 }}>You'll pay securely in your browser, then come back here. Ads go live after review.</p>
    </div>
  );
}
