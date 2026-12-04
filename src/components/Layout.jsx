import { useState, useEffect } from 'react';
import GetAppBanner from './GetAppBanner';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import LanguageSelector from './LanguageSelector';
import { useI18n } from '../i18n/I18nContext';
import { useKids } from '../context/KidsContext';
import { downloadsSupported } from '../utils/downloads';
import Avatar from './Avatar';

function useIsMobile() {
  // Check if it's a mobile/tablet device using user agent
  const checkMobile = () => {
    const ua = navigator.userAgent;
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isSmallWidth = window.innerWidth < 1024;
    return isMobileUA || isSmallWidth;
  };
  const [mobile, setMobile] = useState(checkMobile());
  useEffect(() => {
    const fn = () => setMobile(checkMobile());
    window.addEventListener('resize', fn);
    return () => window.removeEventListener('resize', fn);
  }, []);
  return mobile;
}

const MAIN_NAV = [
  { path: '/', labelKey: 'home', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg> },
  { path: '/browse', labelKey: 'browse', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg> },
  { path: '/live', labelKey: 'live_tv', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 010 8.49m-8.48 0a6 6 0 010-8.49m11.31-2.82a10 10 0 010 14.14m-14.14 0a10 10 0 010-14.14"/></svg> },
  { path: '/cc', labelKey: 'free_cinema', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9.5"/><path d="M10.5 9.8a3 3 0 100 4.4M17 9.8a3 3 0 100 4.4"/></svg> },
  { path: '/watchlist', labelKey: 'my_list', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg> },
  { path: '/discover', labelKey: 'Discover', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8"/><circle cx="12" cy="12" r="10"/></svg> },
  { path: '/search', labelKey: 'search', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg> },
];

const SECTIONS = [
  { path: '/browse', labelKey: 'african_movies', genre: 'nollywood' },
  { path: '/browse', labelKey: 'international', genre: 'international' },
  { path: '/browse', labelKey: 'sports', genre: 'sports' },
  { path: '/browse', labelKey: 'documentaries', genre: 'documentaries' },
  { path: '/browse', labelKey: 'religious', genre: 'religious' },
];

const BOTTOM_NAV = [
  { path: '/', labelKey: 'home', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg> },
  { path: '/browse', labelKey: 'browse', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg> },
  { path: '/shorts', labelKey: 'shorts', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="6" y="2" width="12" height="20" rx="3"/><polygon points="10 9 15 12 10 15 10 9" fill="currentColor"/></svg> },
  { path: '/live', labelKey: 'live', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 010 8.49m-8.48 0a6 6 0 010-8.49"/></svg> },
  { path: '/profile', labelKey: 'profile', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> },
];

function Sidebar() {
  const { t } = useI18n();
  const location = useLocation();
  const { user, logout } = useAuth();

  return (
    <aside style={{
      position: 'fixed', top: 0, left: 0, bottom: 0, width: 220,
      background: '#090909', borderRight: '1px solid rgba(255,255,255,.05)',
      display: 'flex', flexDirection: 'column', zIndex: 900,
      overflowY: 'auto', scrollbarWidth: 'none'
    }}>
      {/* Logo */}
      <div style={{ padding: '16px 20px 20px' }}>
        <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/logo.png" alt="Showmine" style={{ width: 36, height: 36, objectFit: 'contain' }} />
          <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.3rem', fontWeight: 900, letterSpacing: '.1em', color: '#e50914' }}>SHOWMINE</span>
        </Link>
      </div>

      {/* Main nav */}
      <div style={{ padding: '0 10px', marginBottom: 16 }}>
        <p style={{
          fontSize: '.58rem', fontWeight: 800, letterSpacing: '.14em',
          textTransform: 'uppercase', color: 'rgba(255,255,255,.2)',
          padding: '0 10px 6px', margin: 0
        }}>{t('home')}</p>
        {MAIN_NAV.map(item => {
          const active = location.pathname === item.path;
          return (
            <Link key={item.path} to={item.path} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '9px 10px', borderRadius: 8, marginBottom: 1,
              textDecoration: 'none', transition: 'all .15s',
              background: active ? 'rgba(229,9,20,.1)' : 'transparent',
              color: active ? '#fff' : 'rgba(255,255,255,.45)',
              borderLeft: `2px solid ${active ? '#e50914' : 'transparent'}`
            }}>
              <span style={{ color: active ? '#e50914' : 'rgba(255,255,255,.3)', flexShrink: 0 }}>{item.icon}</span>
              <span style={{ fontSize: '.82rem', fontWeight: active ? 700 : 500 }}>{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </div>

      {/* Sections */}
      <div style={{ padding: '0 10px', marginBottom: 16 }}>
        <p style={{
          fontSize: '.58rem', fontWeight: 800, letterSpacing: '.14em',
          textTransform: 'uppercase', color: 'rgba(255,255,255,.2)',
          padding: '0 10px 6px', margin: 0
        }}>{t('sections')}</p>
        {SECTIONS.map(item => (
          <Link key={item.labelKey} to={item.genre ? `${item.path}?genre=${item.genre}` : item.path} style={{
            display: 'block', padding: '8px 10px', borderRadius: 8,
            textDecoration: 'none', color: 'rgba(255,255,255,.38)',
            fontSize: '.8rem', marginBottom: 1
          }}>{t(item.labelKey)}</Link>
        ))}
      </div>

      {/* Account */}
      <div style={{
        padding: '12px 10px 16px', marginTop: 'auto',
        borderTop: '1px solid rgba(255,255,255,.05)'
      }}>
        <p style={{
          fontSize: '.58rem', fontWeight: 800, letterSpacing: '.14em',
          textTransform: 'uppercase', color: 'rgba(255,255,255,.2)',
          padding: '0 10px 6px', margin: 0
        }}>Account</p>

        {/* User info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', marginBottom: 4 }}>
          <Avatar user={user} size={32} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '.78rem', fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.full_name || user?.username}
            </div>
            <div style={{ fontSize: '.65rem', color: 'rgba(255,255,255,.3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.sub ? user.sub.plan : 'Free'}
            </div>
          </div>
        </div>

        <div style={{ padding: '6px 10px 10px' }}>
          <LanguageSelector compact />
        </div>
        <Link to="/profile" style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '8px 10px', borderRadius: 8, marginBottom: 1,
          textDecoration: 'none', color: 'rgba(255,255,255,.45)', fontSize: '.82rem'
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          My Account
        </Link>
        <Link to="/subscribe" style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '8px 10px', borderRadius: 8, marginBottom: 1,
          textDecoration: 'none', color: 'rgba(255,255,255,.45)', fontSize: '.82rem'
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
          Subscription
        </Link>
        <button onClick={logout} style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '8px 10px', borderRadius: 8, width: '100%',
          background: 'none', border: 'none', color: '#e50914',
          fontSize: '.82rem', cursor: 'pointer', textAlign: 'left'
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          Sign Out
        </button>
      </div>
    </aside>
  );
}

function MobileTopNav() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isHeroPage = location.pathname === '/' || location.pathname.startsWith('/watch/');

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, height: 60,
      background: isHeroPage
        ? 'linear-gradient(to bottom, rgba(0,0,0,.85) 0%, transparent 100%)'
        : 'rgba(9,9,9,.97)',
      borderBottom: isHeroPage ? 'none' : '1px solid rgba(255,255,255,.05)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '0 16px', zIndex: 1000
    }}>
      <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
        <img src="/logo.png" alt="Showmine" style={{ width: 30, height: 30, objectFit: 'contain' }} />
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.2rem', fontWeight: 900, letterSpacing: '.1em', color: '#e50914' }}>SHOWMINE</span>
      </Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {user && (!user.sub || /free/i.test(user.sub?.plan || 'Free')) && (
          <Link to="/subscribe" style={{
            display: 'flex', alignItems: 'center', gap: 5, textDecoration: 'none',
            background: '#e50914', color: '#fff', borderRadius: 20, padding: '6px 12px',
            fontFamily: "'Barlow Condensed', sans-serif", fontSize: '.78rem', fontWeight: 800,
            letterSpacing: '.06em', textTransform: 'uppercase'
          }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2 8l4 10h12l4-10-6 4-4-7-4 7z"/></svg>
            Go Premium
          </Link>
        )}
        {downloadsSupported() && (
          <button aria-label="My Downloads" onClick={() => navigate('/downloads')} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,.7)', cursor: 'pointer', display: 'flex' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11"/><polyline points="7 10 12 15 17 10"/><path d="M5 20h14"/></svg>
          </button>
        )}
        <button onClick={() => navigate('/search')} style={{
          background: 'none', border: 'none',
          color: 'rgba(255,255,255,.7)', cursor: 'pointer', display: 'flex'
        }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
        </button>
        <div onClick={() => navigate('/profile')} style={{ cursor: 'pointer' }} aria-label="Profile">
          <Avatar user={user} size={32} ring="rgba(255,255,255,.18)" />
        </div>
      </div>
    </div>
  );
}

// Remembers the last tab so the indicator can glide from it to the new one
// (Layout remounts on every route change).
let lastTabIndex = -1;

function MobileBottomNav() {
  const { t } = useI18n();
  const { user } = useAuth();
  const location = useLocation();
  const idx = BOTTOM_NAV.findIndex(i => i.path === location.pathname);
  const [pos, setPos] = useState(lastTabIndex >= 0 ? lastTabIndex : idx);
  const changed = lastTabIndex !== idx && idx >= 0;
  useEffect(() => {
    const r = requestAnimationFrame(() => setPos(idx));
    if (idx >= 0) lastTabIndex = idx;
    return () => cancelAnimationFrame(r);
  }, [idx]);
  const n = BOTTOM_NAV.length;
  return (
    <nav data-nopress style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, height: 64,
      background: 'rgba(9,9,9,.92)', backdropFilter: 'blur(16px) saturate(1.4)', WebkitBackdropFilter: 'blur(16px) saturate(1.4)',
      borderTop: '1px solid rgba(255,255,255,.06)',
      display: 'flex', alignItems: 'center', zIndex: 1000,
      paddingBottom: 'env(safe-area-inset-bottom, 0px)'
    }}>
      {pos >= 0 && (
        <div aria-hidden style={{ position: 'absolute', top: 0, left: 0, width: `${100 / n}%`, height: '100%', pointerEvents: 'none',
          transform: `translateX(${pos * 100}%)`, transition: 'transform .42s cubic-bezier(.3, 1.35, .5, 1)' }}>
          <div style={{ position: 'absolute', top: 0, left: '50%', width: 34, height: 3, marginLeft: -17, borderRadius: '0 0 4px 4px', background: '#e50914', boxShadow: '0 0 14px 2px rgba(229,9,20,.7)' }} />
          <div style={{ position: 'absolute', top: 6, left: '50%', width: 56, height: 36, marginLeft: -28, borderRadius: 18, background: 'radial-gradient(closest-side, rgba(229,9,20,.22), transparent)' }} />
        </div>
      )}
      {BOTTOM_NAV.map((item, i) => {
        const active = i === idx;
        const isProfile = item.path === '/profile';
        return (
          <Link key={item.path} to={item.path} replace={active} style={{
            position: 'relative', flex: 1, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center',
            gap: 3, textDecoration: 'none', padding: '8px 0',
            color: active ? '#fff' : 'rgba(255,255,255,.4)',
            transition: 'color .2s'
          }}>
            <span style={{ display: 'flex', color: active ? '#e50914' : 'inherit', animation: active && changed ? 'smPop .45s cubic-bezier(.3,1.5,.5,1)' : 'none' }}>
              {isProfile && user
                ? <Avatar user={user} size={23} ring={active ? '#e50914' : 'rgba(255,255,255,.25)'} />
                : item.icon}
            </span>
            <span style={{ fontSize: '.58rem', fontWeight: active ? 800 : 500, letterSpacing: '.02em' }}>
              {t(item.labelKey)}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export default function Layout({ children }) {
  const { active: kidsMode } = useKids();
  const isMobile = useIsMobile();
  const location = useLocation();
  const isHeroPage = location.pathname === '/' || location.pathname.startsWith('/watch/');
  const isFullScreen = location.pathname === '/shorts';
  const navType = useNavigationType();
  const tabSwitch = BOTTOM_NAV.some(i => i.path === location.pathname);

  return (
    <div style={{ background: '#000', minHeight: '100vh', display: 'flex' }}>

      {/* Desktop sidebar */}
      {!isMobile && !kidsMode && <Sidebar />}

      {/* Main content */}
      <div style={{
        flex: 1,
        marginLeft: isMobile || kidsMode ? 0 : 220,
        minWidth: 0,
        overflowX: 'clip', // 'clip' (not 'hidden') so position:sticky works inside pages
        paddingTop: isMobile && !isHeroPage && !isFullScreen && !kidsMode ? 60 : 0,
        paddingBottom: kidsMode ? 0 : isMobile ? 64 : 40,
      }}>
        {/* Mobile top nav */}
        {isMobile && !isFullScreen && !kidsMode && <MobileTopNav />}

        <div className={`sm-page${navType === 'POP' ? ' back' : tabSwitch ? ' up' : ''}`}>{children}</div>
      </div>

      {/* Mobile bottom nav */}
      {isMobile && !kidsMode && <MobileBottomNav />}
      {isMobile && !kidsMode && !isFullScreen && <GetAppBanner />}

      <style>{`
        * { scrollbar-width: none; -ms-overflow-style: none; }
        *::-webkit-scrollbar { display: none; }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}