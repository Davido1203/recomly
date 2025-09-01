import { useState } from 'react';
import Router from 'next/router';
import { apiBase } from '../../lib/api';

export default function MerchantLogin() {
  const [email, setEmail] = useState('demo@recommendy.app');
  const [password, setPassword] = useState('password');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`${apiBase()}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Login failed');
      localStorage.setItem('token', data.token || 'dev-token');
      localStorage.setItem('userId', data.userId || '');
      Router.replace('/merchant');
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }

  return (
    <main style={styles.main}>
      <div style={styles.card}>
        <h1>Merchant Login</h1>
        <form onSubmit={onSubmit}>
          <label style={styles.label}>E-Mail</label>
          <input style={styles.input} value={email} onChange={e=>setEmail(e.target.value)} />
          <label style={styles.label}>Password</label>
          <input style={styles.input} type="password" value={password} onChange={e=>setPassword(e.target.value)} />
          <button style={styles.button} disabled={loading}>{loading ? '...' : 'Login'}</button>
          {error && <p style={{ color:'crimson' }}>{error}</p>}
        </form>
        <p style={{ fontSize:12, opacity:.7 }}>Dev mode: API accepts known emails without real JWT.</p>
      </div>
    </main>
  );
}

const styles = {
  main: { minHeight: '100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#f7f7fb', padding:24 },
  card: { width: '100%', maxWidth: 420, background:'#fff', padding:24, borderRadius:16, boxShadow:'0 10px 30px rgba(0,0,0,0.06)' },
  label: { display:'block', fontWeight:600, marginTop:12 },
  input: { width:'100%', padding:'10px 12px', border:'1px solid #e5e7eb', borderRadius:8, marginTop:6 },
  button: { marginTop:16, width:'100%', padding:'12px 16px', borderRadius:8, border:'none', background:'#111827', color:'#fff', fontWeight:700, cursor:'pointer' }
};
