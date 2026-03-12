import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';

const styles = {
  body: {
    margin: 0,
    padding: '24px',
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    color: '#374151',
    background: 'linear-gradient(135deg, #003883 0%, #1e5ba3 25%, #e2eaf4 100%)',
    WebkitFontSmoothing: 'antialiased',
    MozOsxFontSmoothing: 'grayscale',
    boxSizing: 'border-box',
  },
  authContainer: {
    width: '100%',
    maxWidth: '440px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  authCard: {
    background: '#FFFFFF',
    width: '100%',
    borderRadius: '8px',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)',
    padding: '40px',
    boxSizing: 'border-box',
    position: 'relative',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '32px',
  },
  logoBefore: {
    display: 'block',
    width: '16px',
    height: '16px',
    backgroundColor: '#EE7D11',
    borderRadius: '4px',
    boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.2)',
    flexShrink: 0,
  },
  logo: {
    fontSize: '18px',
    fontWeight: 700,
    color: '#003883',
    letterSpacing: '-0.02em',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  envBadge: {
    background: 'rgba(238, 125, 17, 0.1)',
    color: '#c25e00',
    fontSize: '11px',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    padding: '4px 8px',
    borderRadius: '4px',
    border: '1px solid rgba(238, 125, 17, 0.2)',
  },
  titleGroup: {
    marginBottom: '32px',
  },
  h1: {
    fontSize: '24px',
    fontWeight: 600,
    color: '#111827',
    margin: '0 0 6px 0',
    letterSpacing: '-0.02em',
    lineHeight: 1.2,
  },
  subtitle: {
    fontSize: '14px',
    color: '#6B7280',
    margin: 0,
    lineHeight: 1.5,
  },
  formGroup: {
    marginBottom: '24px',
  },
  label: {
    display: 'block',
    fontSize: '13px',
    fontWeight: 500,
    color: '#374151',
    marginBottom: '8px',
  },
  input: {
    width: '100%',
    padding: '10px 14px',
    fontSize: '14px',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    color: '#111827',
    background: '#ffffff',
    border: '1px solid #D1D5DB',
    borderRadius: '6px',
    boxSizing: 'border-box',
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
    boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.02) inset',
    outline: 'none',
  },
  inputFocus: {
    borderColor: '#003883',
    boxShadow: '0 0 0 3px rgba(0, 56, 131, 0.15)',
  },
  btnPrimary: {
    width: '100%',
    background: '#003883',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    padding: '12px 16px',
    fontSize: '14px',
    fontWeight: 500,
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    cursor: 'pointer',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    gap: '10px',
    transition: 'background-color 0.15s ease',
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
  },
  btnPrimaryHover: {
    background: '#002b66',
  },
  helperText: {
    fontSize: '13px',
    color: '#6B7280',
    margin: '16px 0 0 0',
    textAlign: 'center',
    lineHeight: 1.5,
  },
  divider: {
    height: '1px',
    background: '#E5E7EB',
    margin: '32px 0 24px 0',
    width: '100%',
  },
  securityText: {
    fontSize: '12px',
    color: '#6B7280',
    textAlign: 'center',
    margin: 0,
    lineHeight: 1.5,
  },
  securityLink: {
    color: '#374151',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
    transition: 'color 0.15s ease',
    cursor: 'pointer',
  },
  pageFooter: {
    marginTop: '32px',
    display: 'flex',
    gap: '12px',
    fontSize: '12px',
    color: '#475569',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  footerLink: {
    color: 'inherit',
    textDecoration: 'none',
    transition: 'color 0.15s ease',
    cursor: 'pointer',
  },
  footerDot: {
    width: '3px',
    height: '3px',
    background: 'currentColor',
    borderRadius: '50%',
    opacity: 0.4,
    display: 'inline-block',
  },
};

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isBtnHovered, setIsBtnHovered] = useState(false);
  const [footerHover, setFooterHover] = useState(null);
  const [securityLinkHover, setSecurityLinkHover] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
  };

  return (
    <div style={styles.authContainer}>
      <main style={styles.authCard}>
        <header style={styles.cardHeader}>
          <div style={styles.logo}>
            <span style={styles.logoBefore}></span>
            Eurofins Logistics
          </div>
          <div style={styles.envBadge}>Demo</div>
        </header>

        <div style={styles.titleGroup}>
          <h1 style={styles.h1}>Sign in to Eurofins Logistics</h1>
          <p style={styles.subtitle}>Use your work email to continue</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={styles.formGroup}>
            <label htmlFor="email" style={styles.label}>Work email</label>
            <input
              type="email"
              id="email"
              name="email"
              placeholder="name@eurofins.com"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              style={{
                ...styles.input,
                ...(isFocused ? styles.inputFocus : {}),
              }}
            />
          </div>

          <button
            type="submit"
            style={{
              ...styles.btnPrimary,
              ...(isBtnHovered ? styles.btnPrimaryHover : {}),
            }}
            onMouseEnter={() => setIsBtnHovered(true)}
            onMouseLeave={() => setIsBtnHovered(false)}
          >
            <svg
              viewBox="0 0 21 21"
              fill="currentColor"
              aria-hidden="true"
              style={{ width: '18px', height: '18px' }}
            >
              <path d="M1 1h9v9H1zM11 1h9v9h-9zM1 11h9v9H1zM11 11h9v9h-9z" />
            </svg>
            Continue with Microsoft
          </button>
        </form>

        <p style={styles.helperText}>We'll redirect you to Microsoft to finish signing in.</p>

        <div style={styles.divider}></div>

        <p style={styles.securityText}>
          By continuing, you agree to the{' '}
          <a
            href="#"
            style={{
              ...styles.securityLink,
              color: securityLinkHover ? '#111827' : '#374151',
            }}
            onMouseEnter={() => setSecurityLinkHover(true)}
            onMouseLeave={() => setSecurityLinkHover(false)}
            onClick={(e) => e.preventDefault()}
          >
            acceptable use policy
          </a>
          .
        </p>
      </main>

      <footer style={styles.pageFooter}>
        {[
          { label: 'Privacy', key: 'privacy' },
          { dot: true, key: 'd1' },
          { label: 'Acceptable Use', key: 'acceptable' },
          { dot: true, key: 'd2' },
          { label: 'Need help?', key: 'help' },
          { dot: true, key: 'd3' },
          { label: '© Eurofins Logistics', key: 'copy', noLink: true },
        ].map((item) => {
          if (item.dot) {
            return <span key={item.key} style={styles.footerDot}></span>;
          }
          if (item.noLink) {
            return <span key={item.key}>{item.label}</span>;
          }
          return (
            <a
              key={item.key}
              href="#"
              style={{
                ...styles.footerLink,
                color: footerHover === item.key ? '#003883' : 'inherit',
              }}
              onMouseEnter={() => setFooterHover(item.key)}
              onMouseLeave={() => setFooterHover(null)}
              onClick={(e) => e.preventDefault()}
            >
              {item.label}
            </a>
          );
        })}
      </footer>
    </div>
  );
};

const App = () => {
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
      * { box-sizing: border-box; }
      input::placeholder { color: #9CA3AF; }
    `;
    document.head.appendChild(style);

    const originalBodyStyle = document.body.getAttribute('style');
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.minHeight = '100vh';
    document.body.style.background = 'linear-gradient(135deg, #003883 0%, #1e5ba3 25%, #e2eaf4 100%)';

    return () => {
      document.head.removeChild(style);
      if (originalBodyStyle) {
        document.body.setAttribute('style', originalBodyStyle);
      } else {
        document.body.removeAttribute('style');
      }
    };
  }, []);

  return (
    <Router basename="/">
      <div style={styles.body}>
        <Routes>
          <Route path="/" element={<LoginPage />} />
        </Routes>
      </div>
    </Router>
  );
};

export default App;