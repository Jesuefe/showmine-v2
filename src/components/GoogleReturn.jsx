import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';
import { useAuth } from '../context/AuthContext';

// The browser hands the app a one-time code (showmine://login?code=…) after Google
// sign-in. Swap it for a session here; this works even if the app was restarted meanwhile.
export default function GoogleReturn() {
  const { completeLogin } = useAuth() || {};
  const navigate = useNavigate();
  const busy = useRef(false);

  useEffect(() => {
    const run = async () => {
      const code = localStorage.getItem('sm_google_code');
      if (!code || busy.current) return;
      busy.current = true;
      localStorage.removeItem('sm_google_code');
      try {
        const r = (await client.get('/google.php', { params: { action: 'redeem', code } })).data;
        if (r.ok && r.status === 'ok') {
          localStorage.removeItem('sm_google_poll');
          completeLogin(r.token, r.user);
          navigate('/', { replace: true });
        } else if (r.ok && r.status === 'new') {
          localStorage.removeItem('sm_google_poll');
          localStorage.setItem('sm_google_new', JSON.stringify({ id: r.ticket, profile: { email: r.email, name: r.name }, until: Date.now() + 20 * 60 * 1000 }));
          navigate('/register?google=1', { replace: true });
          window.location.reload();
        }
      } catch { /* the poll fallback may still pick it up */ }
      busy.current = false;
    };
    run();
    window.addEventListener('sm-google-code', run);
    return () => window.removeEventListener('sm-google-code', run);
  }, [completeLogin, navigate]);
  return null;
}
