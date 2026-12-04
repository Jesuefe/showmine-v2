import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import client from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import LanguageSelector from '../components/LanguageSelector';
import useGoogle from '../hooks/useGoogle';
import GoogleButton, { OrDivider } from '../components/GoogleButton';

const ageOf = (d) => { if (!d) return null; const b = new Date(d); if (isNaN(b)) return null; const n = new Date(); let a = n.getFullYear() - b.getFullYear(); const m = n.getMonth() - b.getMonth(); if (m < 0 || (m === 0 && n.getDate() < b.getDate())) a--; return a; };
const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '.9rem 1rem', background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 10, color: '#fff', fontSize: '1rem', outline: 'none', colorScheme: 'dark' };
const labelStyle = { display: 'block', fontSize: '.78rem', color: 'rgba(255,255,255,.5)', marginBottom: 6 };
const small = { fontSize: '.78rem', color: 'rgba(255,255,255,.45)', lineHeight: 1.5, margin: '10px 0 0' };

function readGoogleNew() {
  try { const s = JSON.parse(sessionStorage.getItem('sm_google_new') || 'null'); return s && Date.now() < s.until ? s : null; } catch { return null; }
}

export default function Register() {
  const { t } = useI18n();
  const { login, completeLogin } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextRaw = params.get('next') || '/';
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/';
  const nextQ = next !== '/' ? `?next=${encodeURIComponent(next)}` : '';

  const [g, setG] = useState(readGoogleNew);            // set when a brand-new Google user is finishing sign-up
  const [form, setForm] = useState({ full_name: g?.profile?.name || '', email: g?.profile?.email || '', username: '', password: '', dob: '' });
  const [show, setShow] = useState(false);
  const [guardian, setGuardian] = useState(false);
  const [agree, setAgree] = useState(false);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const boxRef = useRef(null);

  const google = useGoogle({
    onSignedIn: () => navigate(next, { replace: true }),
    onNew: (profile) => { setG(readGoogleNew()); setForm(f => ({ ...f, full_name: profile.name || f.full_name, email: profile.email })); setStep(0); },
  });

  const age = ageOf(form.dob);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  // Steps: email sign-up asks 4 short questions; a new Google user only needs the last 3 (name/email come from Google)
  const steps = g ? ['username', 'dob', 'terms'] : ['who', 'account', 'dob', 'terms'];
  const cur = steps[Math.min(step, steps.length - 1)];

  const validate = () => {
    if (cur === 'who') {
      if (!form.full_name.trim()) return 'Please tell us your name';
      if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return 'Enter a valid email address';
    }
    if (cur === 'account' && form.password.length < 6) return 'Password must be at least 6 characters';
    if (cur === 'account' && form.username && !/^[A-Za-z0-9_.]{3,30}$/.test(form.username)) return 'Username: 3–30 letters, numbers, dots or underscores';
    if (cur === 'username' && form.username && !/^[A-Za-z0-9_.]{3,30}$/.test(form.username)) return 'Username: 3–30 letters, numbers, dots or underscores';
    if (cur === 'dob') {
      if (age === null || age < 0 || age > 120) return 'Please enter your date of birth';
      if (age < 13) return 'Showmine is not available to children under 13.';
      if (age < 18 && !guardian) return 'Please confirm your parent or guardian has agreed to you using Showmine.';
    }
    return '';
  };

  const go = (d) => { setDir(d); setStep(s => Math.max(0, s + d)); setError(''); };
  const next_ = () => { const v = validate(); if (v) return setError(v); go(1); };

  const submit = async () => {
    const v = validate(); if (v) return setError(v);
    if (!agree) return setError('Please accept the Terms and Privacy Policy to continue');
    setLoading(true); setError('');
    try {
      if (g) {
        const r = (await client.post('/google.php?action=complete', {
          poll: g.id, username: form.username, full_name: form.full_name, date_of_birth: form.dob, guardian_consent: age < 18 ? guardian : false, accepted_terms: true,
        })).data;
        if (r.ok) { sessionStorage.removeItem('sm_google_new'); completeLogin(r.token, r.user); navigate(next, { replace: true }); }
        else setError(r.error || 'Sign-up failed');
      } else {
        const res = await client.post('/auth.php?action=register', {
          full_name: form.full_name, email: form.email.trim(), username: form.username, password: form.password,
          date_of_birth: form.dob, guardian_consent: age < 18 ? guardian : false, accepted_terms: true,
        });
        if (res.data.ok) {
          const lr = await login(form.email.trim(), form.password);
          if (lr.ok) navigate(next, { replace: true }); else navigate('/login' + nextQ);
        } else setError(res.data.error || 'Registration failed');
      }
    } catch (err) {
      setError(err?.response?.data?.error || 'Network error. Please try again.');
    } finally { setLoading(false); }
  };

  const onEnter = (e) => { if (e.key === 'Enter') { e.preventDefault(); cur === 'terms' ? submit() : next_(); } };
  useEffect(() => { boxRef.current?.querySelector('input:not([type=checkbox])')?.focus({ preventScroll: true }); }, [cur]);

  const title = { who: "Let's get you started", account: 'Secure your account', username: 'Pick a username', dob: 'When were you born?', terms: 'Almost done' }[cur];
  const sub = { who: 'What should we call you?', account: 'Choose how you will sign in.', username: 'This is how others will see you. You can leave it blank.', dob: 'We use this to keep Showmine age-appropriate.', terms: 'One last thing before you start watching.' }[cur];
  const strength = form.password.length >= 10 ? 3 : form.password.length >= 8 ? 2 : form.password.length >= 6 ? 1 : 0;

  return (
    <div style={{ minHeight: '100vh', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', position: 'relative' }}>
      <style>{`@keyframes smIn{from{opacity:0;transform:translateX(calc(var(--d)*28px))}to{opacity:1;transform:none}}`}</style>
      <div style={{ position: 'absolute', top: 16, right: 16, zIndex: 10 }}><LanguageSelector compact /></div>
      <div style={{ width: '100%', maxWidth: 420 }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <Link to="/" style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '2rem', fontWeight: 900, letterSpacing: '.1em', color: '#e50914', textDecoration: 'none' }}>SHOWMINE</Link>
        </div>

        <div style={{ background: '#111', border: '1px solid rgba(255,255,255,.08)', borderRadius: 16, padding: '1.75rem' }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 18 }}>
            {steps.map((_, i) => <div key={i} style={{ flex: 1, height: 4, borderRadius: 4, background: i <= step ? '#e50914' : 'rgba(255,255,255,.1)', transition: 'background .3s' }} />)}
          </div>

          <div key={cur} ref={boxRef} onKeyDown={onEnter} style={{ '--d': dir, animation: 'smIn .28s ease both' }}>
            <h1 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.7rem', fontWeight: 800, margin: '0 0 4px' }}>{title}</h1>
            <p style={{ color: 'rgba(255,255,255,.5)', fontSize: '.88rem', margin: '0 0 18px' }}>{sub}</p>

            {error && <div style={{ background: 'rgba(229,9,20,.1)', border: '1px solid rgba(229,9,20,.3)', borderRadius: 8, padding: '.7rem 1rem', color: '#ff6b6b', fontSize: '.84rem', marginBottom: '1rem' }}>{error}</div>}

            {cur === 'who' && (<>
              <label style={labelStyle}>Full name</label>
              <input style={inputStyle} value={form.full_name} onChange={set('full_name')} placeholder="Your name" autoComplete="name" />
              <div style={{ height: 14 }} />
              <label style={labelStyle}>Email</label>
              <input style={inputStyle} type="email" value={form.email} onChange={set('email')} placeholder="you@email.com" autoComplete="email" />
            </>)}

            {cur === 'account' && (<>
              <label style={labelStyle}>Username (optional)</label>
              <input style={inputStyle} value={form.username} onChange={set('username')} placeholder="e.g. movie_fan" autoComplete="username" autoCapitalize="none" />
              <div style={{ height: 14 }} />
              <label style={labelStyle}>Password</label>
              <div style={{ position: 'relative' }}>
                <input style={{ ...inputStyle, paddingRight: 64 }} type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} placeholder="At least 6 characters" autoComplete="new-password" />
                <button type="button" onClick={() => setShow(!show)} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'rgba(255,255,255,.6)', fontSize: '.78rem', cursor: 'pointer', padding: 8 }}>{show ? 'Hide' : 'Show'}</button>
              </div>
              <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
                {[1, 2, 3].map(i => <div key={i} style={{ flex: 1, height: 3, borderRadius: 3, background: strength >= i ? ['#ef4444', '#f59e0b', '#22c55e'][strength - 1] : 'rgba(255,255,255,.1)' }} />)}
              </div>
            </>)}

            {cur === 'username' && (<>
              <label style={labelStyle}>Username</label>
              <input style={inputStyle} value={form.username} onChange={set('username')} placeholder="e.g. movie_fan" autoCapitalize="none" />
              {g?.profile?.email && <p style={small}>Signing up as {g.profile.email}</p>}
            </>)}

            {cur === 'dob' && (<>
              <input style={inputStyle} type="date" value={form.dob} onChange={set('dob')} max={new Date().toISOString().slice(0, 10)} />
              {age !== null && age >= 13 && age < 18 && (
                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: '.8rem', color: 'rgba(255,255,255,.65)', marginTop: 14, lineHeight: 1.5 }}>
                  <input type="checkbox" checked={guardian} onChange={e => setGuardian(e.target.checked)} style={{ marginTop: 3 }} />
                  <span>I am under 18 and my parent or guardian has agreed to me creating this account and to our data being processed as described in the Privacy Policy.</span>
                </label>
              )}
              {age !== null && age < 13 && <p style={{ ...small, color: '#f87171' }}>Showmine is not available to children under 13.</p>}
            </>)}

            {cur === 'terms' && (<>
              <div style={{ background: 'rgba(255,255,255,.04)', borderRadius: 10, padding: '12px 14px', fontSize: '.85rem', color: 'rgba(255,255,255,.7)', lineHeight: 1.7, marginBottom: 14 }}>
                <div><span style={{ color: 'rgba(255,255,255,.4)' }}>Name</span> &nbsp;{form.full_name || g?.profile?.name}</div>
                <div><span style={{ color: 'rgba(255,255,255,.4)' }}>Email</span> &nbsp;{form.email}</div>
              </div>
              <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: '.84rem', color: 'rgba(255,255,255,.7)', lineHeight: 1.5 }}>
                <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} style={{ marginTop: 3 }} />
                <span>I agree to the <Link to="/terms" style={{ color: '#e50914' }}>Terms</Link> and <Link to="/privacy" style={{ color: '#e50914' }}>Privacy Policy</Link></span>
              </label>
            </>)}
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
            {step > 0 && <button type="button" onClick={() => go(-1)} style={{ flex: '0 0 auto', padding: '.85rem 1.1rem', background: 'rgba(255,255,255,.06)', color: '#fff', border: '1px solid rgba(255,255,255,.12)', borderRadius: 10, cursor: 'pointer', fontWeight: 700 }}>Back</button>}
            <button type="button" disabled={loading} onClick={cur === 'terms' ? submit : next_} style={{
              flex: 1, padding: '.85rem', background: loading ? '#333' : '#e50914', color: '#fff', border: 'none', borderRadius: 10,
              fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.05rem', fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', cursor: loading ? 'not-allowed' : 'pointer',
            }}>{cur === 'terms' ? (loading ? t('creating_account') : t('create_account_btn')) : 'Continue'}</button>
          </div>

          {!g && step === 0 && google.enabled && (<><OrDivider /><GoogleButton onClick={google.start} busy={google.busy} onCancel={google.cancel} label="Sign up with Google" /></>)}

          {!g && (
            <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '.84rem', color: 'rgba(255,255,255,.4)' }}>
              {t('already_have_account')}{' '}<Link to={'/login' + nextQ} style={{ color: '#e50914', fontWeight: 700 }}>{t('sign_in')}</Link>
            </p>
          )}
          {g && <p style={{ textAlign: 'center', marginTop: '1rem' }}><button type="button" onClick={() => { sessionStorage.removeItem('sm_google_new'); setG(null); setStep(0); }} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,.4)', fontSize: '.8rem', cursor: 'pointer' }}>Use email instead</button></p>}
        </div>
        <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '.72rem', color: 'rgba(255,255,255,.2)' }}>© 2026 Showmine Entertainment</p>
      </div>
    </div>
  );
}
