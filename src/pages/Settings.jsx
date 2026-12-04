import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { account } from '../api/extras';
import { PageHeader, Field, Button, Notice, heading } from '../components/ui';
import { Capacitor } from '@capacitor/core';
import client from '../api/client';
import { introSoundOn, setIntroSound } from '../components/LaunchIntro';

const card = { background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.07)', borderRadius: 14, padding: 18, marginBottom: 16 };
const h2 = { ...heading, fontSize: '1.05rem', margin: '0 0 14px', letterSpacing: '.03em', textTransform: 'uppercase' };

export default function Settings() {
  const { user, setUser } = useAuth();
  const { lang, setLang, languages } = useI18n();
  const navigate = useNavigate();
  const [adBusy, setAdBusy] = useState(false);
  const openAdvertise = async () => {
    if (adBusy) return;
    setAdBusy(true);
    let url = 'https://ads.showmine.ng/login.php';
    try {
      const res = await client.post('/web_handoff.php?action=create', { next: '/ads' });
      if (res.data?.ok && res.data.code) url = `https://ads.showmine.ng/sso.php?code=${encodeURIComponent(res.data.code)}`;
    } catch { /* fall back to the plain portal */ }
    window.location.href = url;
    setTimeout(() => setAdBusy(false), 3000);
  };

  const [introSound, setIntroSoundState] = useState(introSoundOn);
  const [name, setName] = useState(user?.full_name || '');
  const [profileMsg, setProfileMsg] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwMsg, setPwMsg] = useState({});
  const [savingPw, setSavingPw] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault(); setSavingProfile(true); setProfileMsg({});
    try {
      const r = await account.update({ full_name: name.trim(), preferred_lang: lang });
      if (r.ok) {
        const u = { ...user, full_name: r.user.full_name };
        setUser(u); localStorage.setItem('showmine_user', JSON.stringify(u));
        setProfileMsg({ kind: 'ok', text: 'Saved' });
      } else setProfileMsg({ kind: 'error', text: r.error });
    } catch { setProfileMsg({ kind: 'error', text: 'Network problem. Try again.' }); }
    setSavingProfile(false);
  };

  const changePassword = async (e) => {
    e.preventDefault(); setSavingPw(true); setPwMsg({});
    try {
      const r = await account.changePassword(pw.current, pw.next);
      if (r.ok) { setPw({ current: '', next: '' }); setPwMsg({ kind: 'ok', text: 'Password changed' }); }
      else setPwMsg({ kind: 'error', text: r.error });
    } catch { setPwMsg({ kind: 'error', text: 'Network problem. Try again.' }); }
    setSavingPw(false);
  };

  return (
    <div style={{ minHeight: '100vh', background: '#000', color: '#fff', paddingBottom: 90 }}>
      <PageHeader title="Settings" />
      <div style={{ padding: '6px 20px', maxWidth: 560, margin: '0 auto' }}>

        <form style={card} onSubmit={saveProfile}>
          <h2 style={h2}>Profile</h2>
          <Notice kind={profileMsg.kind}>{profileMsg.text}</Notice>
          <Field label="Email" value={user?.email || ''} disabled style={{ opacity: .6 }} />
          <Field label="Full name" required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} />
          <label style={{ display: 'block', marginBottom: 14 }}>
            <span style={{ display: 'block', fontSize: '.72rem', color: 'rgba(255,255,255,.5)', marginBottom: 6, fontWeight: 600 }}>App language</span>
            <select value={lang} onChange={(e) => setLang(e.target.value)} style={{ width: '100%', padding: '13px 14px', borderRadius: 10, background: '#111', border: '1px solid rgba(255,255,255,.1)', color: '#fff', fontSize: '.95rem' }}>
              {Object.entries(languages || {}).map(([code, l]) => <option key={code} value={code}>{l.name}</option>)}
            </select>
          </label>
          <Button type="submit" loading={savingProfile}>Save profile</Button>
        </form>

        <form style={card} onSubmit={changePassword}>
          <h2 style={h2}>Password</h2>
          <Notice kind={pwMsg.kind}>{pwMsg.text}</Notice>
          <Field label="Current password" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          <Field label="New password (8+ characters)" type="password" autoComplete="new-password" minLength={8} required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          <Button type="submit" variant="ghost" loading={savingPw}>Change password</Button>
        </form>

        {Capacitor.isNativePlatform() && (
          <div style={card}>
            <h2 style={h2}>App start</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '.92rem' }}>Intro sound</div>
                <div style={{ color: 'rgba(255,255,255,.45)', fontSize: '.78rem', marginTop: 3, lineHeight: 1.5 }}>Play the Showmine sound with the opening animation.</div>
              </div>
              <button type="button" role="switch" aria-checked={introSound} onClick={() => { setIntroSound(!introSound); setIntroSoundState(!introSound); }} style={{
                width: 50, height: 28, borderRadius: 28, border: 'none', cursor: 'pointer', position: 'relative', flexShrink: 0,
                background: introSound ? '#e50914' : 'rgba(255,255,255,.15)', transition: 'background .2s'
              }}>
                <span style={{ position: 'absolute', top: 3, left: introSound ? 25 : 3, width: 22, height: 22, borderRadius: '50%', background: '#fff', transition: 'left .25s cubic-bezier(.3,1.5,.5,1)' }} />
              </button>
            </div>
          </div>
        )}

        {!user?.is_minor && (
          <div style={card}>
            <h2 style={h2}>Advertise on Showmine</h2>
            <p style={{ color: 'rgba(255,255,255,.55)', fontSize: '.85rem', lineHeight: 1.5, margin: '0 0 12px' }}>
              Reach Showmine viewers with your own video ad. You'll upload your ad and pay securely on our website.
            </p>
            <Button onClick={openAdvertise} disabled={adBusy}>{adBusy ? 'Opening…' : 'Publish an ad'}</Button>
          </div>
        )}

        <div style={card}>
          <h2 style={h2}>Account</h2>
          <Button variant="ghost" onClick={() => navigate('/sessions')}>Manage devices</Button>
          <Button variant="danger" style={{ marginTop: 10 }} onClick={() => navigate('/delete-account')}>Delete account</Button>
        </div>
      </div>
    </div>
  );
}
