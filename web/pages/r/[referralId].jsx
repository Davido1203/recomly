import { useState } from 'react';

export default function ReferralPage({ query }) {
  const referralId = query.referralId;
  const [status, setStatus] = useState('idle');
  const [staffCode, setStaffCode] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [error, setError] = useState(null);

  async function claim() {
    try {
      setStatus('claiming');
      let coords = {};
      try {
        coords = await new Promise((resolve) => {
          if (!navigator.geolocation) return resolve({});
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
            () => resolve({})
          );
        });
      } catch {}
      const base = process.env.NEXT_PUBLIC_API_BASE || '';
      const resp = await fetch(`${base}/scan/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ referralId, lat: coords.latitude, lng: coords.longitude, userAgent: navigator.userAgent })
      });
      if (!resp.ok) throw new Error('Server error');
      const data = await resp.json();
      setStaffCode(data.staffCode);
      setExpiresAt(data.staffCodeExpiresAt);
      setStatus('claimed');
    } catch (e) {
      setError(e.message || 'Unknown error');
      setStatus('error');
    }
  }

  return (
    <main style={styles.main}>
      <div style={styles.card}>
        <h1>{process.env.NEXT_PUBLIC_BRAND_NAME || 'Recommendy'}</h1>
        <h2>Redeem referral</h2>
        <p>Referral ID: <code>{referralId}</code></p>
        <ol>
          <li>You arrived at the restaurant.</li>
          <li>Tap <strong>"I’m here"</strong> so the staff can confirm.</li>
          <li>Show your **staff code** to the staff.</li>
        </ol>

        {status === 'idle' && <button style={styles.button} onClick={claim}>I’m here</button>}
        {status === 'claiming' && <p>Marking…</p>}
        {status === 'claimed' && (
          <div>
            <p>Show this code to the staff:</p>
            <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: 4, padding: '8px 12px', border: '2px dashed #111827', borderRadius: 12, display:'inline-block' }}>
              {staffCode || '----'}
            </div>
            {expiresAt && <p style={{ fontSize:12, opacity:.7 }}>Valid until: {new Date(expiresAt).toLocaleTimeString()}</p>}
          </div>
        )}
        {status === 'error' && <p style={{ color:'crimson' }}>Error: {error}</p>}
        <p style={{ fontSize: 12, opacity: 0.7 }}>We may store a coarse location and device type for anti-fraud.</p>
      </div>
    </main>
  );
}

ReferralPage.getInitialProps = ({ query }) => ({ query });

const styles = {
  main: { minHeight: '100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#f7f7fb', padding:24 },
  card: { maxWidth: 560, width: '100%', background:'#fff', padding:24, borderRadius:16, boxShadow:'0 10px 30px rgba(0,0,0,0.06)', lineHeight: 1.5 },
  button: { padding:'12px 16px', borderRadius:8, border:'none', background:'#111827', color:'white', cursor:'pointer', fontWeight:600 }
};
