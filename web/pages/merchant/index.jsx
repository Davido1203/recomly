import { useEffect, useState } from 'react';
import Router from 'next/router';
import { apiFetch } from '../../lib/api';

export default function MerchantDashboard() {
  const [token, setToken] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [current, setCurrent] = useState(null);
  const [placeId, setPlaceId] = useState('PLACE_DEMO_123');
  const [name, setName] = useState('Demo Bistro');
  const [address, setAddress] = useState('123 Demo Street');
  const [packages, setPackages] = useState(null);
  const [claims, setClaims] = useState([]);
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [staffCode, setStaffCode] = useState('');

  useEffect(() => {
    const t = localStorage.getItem('token');
    if (!t) return Router.replace('/merchant/login');
    setToken(t);
    refreshRestaurants();
  }, []);

  async function refreshRestaurants() {
    const list = await apiFetch('/merchant/restaurants');
    setRestaurants(list);
    if (list.length && !current) {
      setCurrent(list[0]);
      refreshForRestaurant(list[0].id);
    }
  }

  async function refreshForRestaurant(restaurantId) {
    const pkg = await apiFetch(`/merchant/packages?restaurantId=${restaurantId}`);
    setPackages(pkg);
    const cl = await apiFetch(`/merchant/scans?status=CLAIMED&restaurantId=${restaurantId}`);
    setClaims(cl);
    const tbl = await apiFetch(`/merchant/tables?restaurantId=${restaurantId}`);
    setTables(tbl);
  }

  async function createOrFetchRestaurant() {
    setLoading(true); setMsg(null);
    try {
      const r = await apiFetch('/merchant/restaurants', { method:'POST', body: JSON.stringify({ placeId, name, address }) });
      setMsg('Restaurant linked (3 free scans).');
      await refreshRestaurants();
      setCurrent(r);
      await refreshForRestaurant(r.id);
    } catch (e) { setMsg('Error: ' + e.message); } finally { setLoading(false); }
  }

  async function buyPackage(size) {
    setLoading(true); setMsg(null);
    try {
      await apiFetch('/billing/checkout-session', { method:'POST', body: JSON.stringify({ restaurantId: current.id, packageSize: size }) });
      setMsg(`Added package of ${size} scans.`);
      await refreshForRestaurant(current.id);
    } catch (e) { setMsg('Error: ' + e.message); } finally { setLoading(false); }
  }

  async function addTable() {
    setLoading(true); setMsg(null);
    try {
      const t = await apiFetch('/merchant/tables', { method:'POST', body: JSON.stringify({ restaurantId: current.id, label: 'Table ' + (tables.length + 1) }) });
      setTables([...tables, t]);
      setMsg('Table QR created.');
    } catch (e) { setMsg('Error: ' + e.message); } finally { setLoading(false); }
  }

  async function confirm(referralId) {
    setLoading(true); setMsg(null);
    try {
      await apiFetch('/scan/confirm', { method:'POST', body: JSON.stringify({ referralId }) });
      setMsg('Confirmed.');
      await refreshForRestaurant(current.id);
    } catch (e) { setMsg('Error: ' + e.message); } finally { setLoading(false); }
  }

  async function confirmByCode() {
    setLoading(true); setMsg(null);
    try {
      await apiFetch('/scan/confirm-code', { method:'POST', body: JSON.stringify({ code: staffCode, restaurantId: current.id }) });
      setMsg('Confirmed by code.');
      setStaffCode('');
      await refreshForRestaurant(current.id);
    } catch (e) { setMsg('Error: ' + e.message); } finally { setLoading(false); }
  }

  return (
    <main style={styles.main}>
      <div style={styles.row}>
        <h1>Merchant Dashboard</h1>
        <button style={styles.lightBtn} onClick={()=>{localStorage.removeItem('token'); Router.replace('/merchant/login')}}>Logout</button>
      </div>

      <section style={styles.section}>
        <h2>Link restaurant</h2>
        <div style={styles.grid}>
          <div><label style={styles.label}>Place ID</label><input style={styles.input} value={placeId} onChange={e=>setPlaceId(e.target.value)} /></div>
          <div><label style={styles.label}>Name</label><input style={styles.input} value={name} onChange={e=>setName(e.target.value)} /></div>
          <div><label style={styles.label}>Address</label><input style={styles.input} value={address} onChange={e=>setAddress(e.target.value)} /></div>
        </div>
        <button style={styles.button} disabled={loading} onClick={createOrFetchRestaurant}>{loading ? '...' : 'Link / Create (3 free scans)'}</button>
      </section>

      {restaurants.length > 0 && (
        <section style={styles.section}>
          <h2>My restaurants</h2>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {restaurants.map(r => (
              <button key={r.id} style={styles.tag(r.id === (current && current.id))} onClick={()=>{setCurrent(r); refreshForRestaurant(r.id);}}>
                {r.name} <small style={{ opacity:.6 }}>({r.placeId})</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {current && (
        <>
          <section style={styles.section}>
            <h2>Quota</h2>
            {packages && <p>Available: <b>{packages.freeQuota}</b> / Total: {packages.quota} (used: {packages.used})</p>}
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              {[5,10,20,30].map(s => (
                <button key={s} style={styles.button} disabled={loading} onClick={()=>buyPackage(s)}>
                  Buy package {s} scans
                </button>
              ))}
            </div>
          </section>

          <section style={styles.section}>
            <h2>Confirm by staff code</h2>
            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <input style={styles.input} placeholder='Enter code' value={staffCode} onChange={e=>setStaffCode(e.target.value)} />
              <button style={styles.button} disabled={loading || !staffCode || !current} onClick={confirmByCode}>Confirm</button>
            </div>
          </section>

          <section style={styles.section}>
            <h2>Open claims</h2>
            {claims.length === 0 && <p>No open claims.</p>}
            {claims.map(c => (
              <div key={c.referralId} style={styles.card}>
                <div style={{ display:'flex', justifyContent:'space-between' }}>
                  <div>
                    <div><b>Referral</b>: {c.referralId}</div>
                    <div><b>Claimed</b>: {new Date(c.claimedAt).toLocaleString()}</div>
                  </div>
                  <button style={styles.button} disabled={loading} onClick={()=>confirm(c.referralId)}>Confirm</button>
                </div>
              </div>
            ))}
          </section>

          <section style={styles.section}>
            <h2>Table QRs</h2>
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              {tables.map(t => (<span key={t.id} style={styles.pill}>#{t.qrid} {t.label || ''}</span>))}
            </div>
            <button style={styles.lightBtn} disabled={loading} onClick={addTable}>Create new table QR</button>
          </section>
        </>
      )}

      {msg && <p style={{ marginTop: 16 }}>{msg}</p>}
    </main>
  );
}

const styles = {
  main: { maxWidth: 900, margin:'0 auto', padding: 24 },
  row: { display:'flex', alignItems:'center', justifyContent:'space-between' },
  section: { background:'#fff', padding:16, borderRadius:12, boxShadow:'0 6px 16px rgba(0,0,0,0.05)', marginTop:16 },
  grid: { display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(220px, 1fr))', gap:12 },
  label: { fontWeight:600, display:'block' },
  input: { width:'100%', padding:'10px 12px', border:'1px solid #e5e7eb', borderRadius:8, marginTop:6 },
  button: { padding:'10px 12px', borderRadius:8, border:'none', background:'#111827', color:'#fff', cursor:'pointer', fontWeight:700 },
  lightBtn: { padding:'10px 12px', borderRadius:8, border:'1px solid #e5e7eb', background:'#fff', cursor:'pointer' },
  tag: (active) => ({ padding:'8px 12px', borderRadius:20, border:'1px solid ' + (active?'#111827':'#e5e7eb'), background: active?'#111827':'#fff', color: active?'#fff':'#111827', cursor:'pointer' }),
  card: { padding:12, border:'1px solid #e5e7eb', borderRadius:12, marginTop:8 },
  pill: { display:'inline-block', padding:'6px 10px', border:'1px solid #e5e7eb', borderRadius:999 }
};
