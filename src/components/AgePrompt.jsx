import { useState } from 'react';
import client from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Button } from './ui';

const ageOf = (d) => { if (!d) return null; const b = new Date(d); if (isNaN(b)) return null; const n = new Date(); let a = n.getFullYear() - b.getFullYear(); const m = n.getMonth() - b.getMonth(); if (m < 0 || (m === 0 && n.getDate() < b.getDate())) a--; return a; };

// Accounts made before the age gate: ask once for a date of birth.
export default function AgePrompt() {
  const { user, setUser, logout } = useAuth() || {};
  const [dob, setDob] = useState('');
  const [guardian, setGuardian] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!user || user.has_dob !== false) return null;
  const age = ageOf(dob);

  const save = async () => {
    setErr('');
    if (age === null) return setErr('Enter your date of birth.');
    if (age < 13) return setErr('Showmine is not available to children under 13.');
    if (age < 18 && !guardian) return setErr('Please confirm your parent or guardian has agreed to you using Showmine.');
    setBusy(true);
    try {
      const r = await client.post('/auth.php?action=set_dob', { date_of_birth: dob, guardian_consent: age < 18 ? guardian : false });
      if (!r.data.ok) { setErr(r.data.error || 'Could not save'); }
      else {
        const u = { ...user, has_dob: true, is_minor: !!r.data.is_minor };
        localStorage.setItem('showmine_user', JSON.stringify(u));
        setUser(u);
      }
    } catch (e) { setErr(e.response?.data?.error || 'Could not save. Try again.'); }
    setBusy(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 380, background: '#111', border: '1px solid rgba(255,255,255,.1)', borderRadius: 16, padding: 22, color: '#fff' }}>
        <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: '1.5rem', margin: '0 0 6px' }}>One quick thing</h2>
        <p style={{ color: 'rgba(255,255,255,.6)', fontSize: '.88rem', lineHeight: 1.5, margin: '0 0 16px' }}>
          Please add your date of birth. We use it to keep Showmine age-appropriate and to follow Nigerian data-protection rules. You can only set it once.
        </p>
        <input type="date" value={dob} max={new Date().toISOString().slice(0, 10)} onChange={e => setDob(e.target.value)}
          style={{ width: '100%', boxSizing: 'border-box', padding: '13px 14px', borderRadius: 10, background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.12)', color: '#fff', fontSize: '1rem', colorScheme: 'dark' }} />
        {age !== null && age >= 13 && age < 18 && (
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: '14px 0 0', fontSize: '.82rem', color: 'rgba(255,255,255,.75)', lineHeight: 1.45 }}>
            <input type="checkbox" checked={guardian} onChange={e => setGuardian(e.target.checked)} style={{ marginTop: 3 }} />
            My parent or guardian has agreed to me using Showmine.
          </label>
        )}
        {err && <p style={{ color: '#f87171', fontSize: '.82rem', margin: '12px 0 0' }}>{err}</p>}
        <div style={{ marginTop: 16 }}>
          <Button onClick={save} disabled={busy} style={{ width: '100%' }}>{busy ? 'Saving…' : 'Continue'}</Button>
          {age !== null && age < 13 && <Button variant="ghost" onClick={() => logout && logout()} style={{ width: '100%', marginTop: 8 }}>Log out</Button>}
        </div>
      </div>
    </div>
  );
}
