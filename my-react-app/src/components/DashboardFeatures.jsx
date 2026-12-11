import { useMemo, useState } from 'react';

const panel = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 16,
  padding: 20,
  boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
};

const money = (n, fmt) => fmt(n);

function isWithinPeriod(dateStr, period) {
  if (period === 'all' || !dateStr) return true;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return true;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'today') {
    return parsed >= startOfToday;
  }
  if (period === '7d') {
    const sevenDaysAgo = new Date(startOfToday);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    return parsed >= sevenDaysAgo;
  }
  if (period === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return parsed >= startOfMonth;
  }
  return true;
}

export default function DashboardFeatures({
  shops = [],
  formatMoney = money,
  onOpenShop,
  onScan,
}) {
  const [tab, setTab] = useState('overview');
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState('all');
  const [txnSearch, setTxnSearch] = useState('');

  const allRows = useMemo(
    () =>
      shops.flatMap((s) =>
        (s.transactions || []).map((t) => ({
          ...t,
          shopName: s.name,
          shopId: s.id,
        }))
      ),
    [shops]
  );

  const periodRows = useMemo(
    () => allRows.filter((t) => isWithinPeriod(t.date, period)),
    [allRows, period]
  );

  const bills = useMemo(() => periodRows.filter((t) => !t.isPayment), [periodRows]);
  const payments = useMemo(() => periodRows.filter((t) => t.isPayment), [periodRows]);

  const sales = useMemo(
    () => bills.reduce((n, t) => n + (Number(t.total) || 0), 0),
    [bills]
  );
  const collected = useMemo(
    () => payments.reduce((n, t) => n + (Number(t.total) || 0), 0),
    [payments]
  );
  const outstanding = useMemo(
    () =>
      periodRows.reduce(
        (a, t) => a + (t.isPayment ? -(Number(t.total) || 0) : Number(t.total) || 0),
        0
      ),
    [periodRows]
  );

  const filteredShops = useMemo(
    () =>
      shops.filter((s) =>
        (s.name || '').toLowerCase().includes(query.trim().toLowerCase())
      ),
    [shops, query]
  );

  const recent = useMemo(
    () =>
      [...periodRows]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .slice(0, 8),
    [periodRows]
  );

  const filterTransactions = (items) => {
    const q = txnSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter((t) => {
      const itemNames = (t.items || []).map((x) => x.name).join(' ').toLowerCase();
      return (
        (t.shopName || '').toLowerCase().includes(q) ||
        (t.customerName || '').toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q) ||
        (t.date || '').toLowerCase().includes(q) ||
        itemNames.includes(q)
      );
    });
  };

  const exportCsv = (items, name) => {
    const header = ['Date', 'Shop', 'Customer', 'Type', 'Items', 'Amount', 'Notes'];
    const lines = [
      header,
      ...items.map((t) => [
        t.date || '',
        t.shopName || '',
        t.customerName || (t.customerId ? 'Linked Customer' : 'General'),
        t.isPayment ? 'Payment' : 'Bill',
        (t.items || []).map((x) => `${x.name} x${x.qty || 1}`).join('; '),
        t.total ?? 0,
        t.notes || '',
      ]),
    ].map((r) =>
      r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(',')
    );
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statCard = (label, value, sub, accent = '#2563eb') => (
    <div style={{ ...panel, minWidth: 0 }} className="kv-card-hover">
      <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{label}</div>
      <div
        style={{
          fontSize: 24,
          fontWeight: 800,
          color: '#0f172a',
          marginTop: 8,
          overflowWrap: 'anywhere',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </div>
      <div style={{ fontSize: 11, color: accent, marginTop: 6, fontWeight: 600 }}>{sub}</div>
    </div>
  );

  const tabBtn = (key, label) => {
    const active = tab === key;
    return (
      <button
        key={key}
        type="button"
        onClick={() => setTab(key)}
        style={{
          border: active ? '1px solid #2563eb' : '1px solid #e2e8f0',
          borderRadius: 10,
          padding: '8px 14px',
          background: active ? '#2563eb' : '#ffffff',
          color: active ? '#ffffff' : '#475569',
          fontWeight: 700,
          fontSize: 13,
          cursor: 'pointer',
        }}
      >
        {label}
      </button>
    );
  };

  const renderTable = (items) => {
    const filtered = filterTransactions(items);
    return (
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr>
              {['Date', 'Shop / Customer', 'Details', 'Amount', ''].map((h) => (
                <th
                  key={h}
                  style={{
                    textAlign: 'left',
                    padding: '11px 10px',
                    color: '#64748b',
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: 0.4,
                    borderBottom: '1px solid #e2e8f0',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length ? (
              filtered.map((t, i) => (
                <tr key={`${t.shopId}-${t.id}-${i}`}>
                  <td style={{ padding: '12px 10px', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap', color: '#475569' }}>
                    {t.date}
                  </td>
                  <td style={{ padding: '12px 10px', borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{t.shopName}</div>
                    {t.customerName && (
                      <div style={{ fontSize: 11, color: '#2563eb', fontWeight: 600 }}>
                        {t.customerName}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '12px 10px', borderBottom: '1px solid #f1f5f9', color: '#334155' }}>
                    {t.isPayment
                      ? 'Payment received'
                      : (t.items || []).map((x) => x.name).filter(Boolean).join(', ') ||
                        t.notes ||
                        'Bill'}
                  </td>
                  <td
                    style={{
                      padding: '12px 10px',
                      borderBottom: '1px solid #f1f5f9',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: t.isPayment ? '#15966a' : '#0f172a',
                    }}
                  >
                    {t.isPayment ? '−' : ''}
                    {money(t.total, formatMoney)}
                  </td>
                  <td style={{ padding: '12px 10px', borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => onOpenShop(t.shopId)}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: 7,
                        background: '#f8fafc',
                        color: '#2563eb',
                        fontWeight: 700,
                        fontSize: 12,
                        padding: '5px 10px',
                        cursor: 'pointer',
                      }}
                    >
                      Open →
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>
                  No matching records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <section
      className="kv-animate-in"
      style={{ padding: '12px clamp(16px, 4vw, 40px) 40px', display: 'grid', gap: 16 }}
    >
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', letterSpacing: -0.3 }}>
            Business Analytics
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            Live totals calculated from your saved shop ledgers
          </div>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            aria-label="Filter analytics period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            style={{
              border: '1px solid #dbe3ee',
              borderRadius: 9,
              padding: '9px 12px',
              background: '#fff',
              color: '#0f172a',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="month">This Month</option>
          </select>

          <button
            type="button"
            className="kv-btn-primary"
            onClick={onScan}
            style={{
              border: 0,
              borderRadius: 9,
              padding: '10px 14px',
              background: '#2563eb',
              color: '#fff',
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            ＋ Scan receipt
          </button>

          <button
            type="button"
            className="kv-btn-soft"
            onClick={() => window.print()}
            style={{
              border: '1px solid #dbe3ee',
              borderRadius: 9,
              padding: '10px 14px',
              background: '#fff',
              color: '#334155',
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Print report
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12 }}>
        {statCard('Total Sales / Bills', money(sales, formatMoney), `${bills.length} bill${bills.length !== 1 ? 's' : ''}`)}
        {statCard('Collections Received', money(collected, formatMoney), `${payments.length} payment${payments.length !== 1 ? 's' : ''}`, '#15966a')}
        {statCard('Active Shops', shops.length, `${shops.length} shop ledger${shops.length !== 1 ? 's' : ''}`)}
        {statCard(
          'Net Balance',
          money(outstanding, formatMoney),
          outstanding > 0 ? 'Pending collection' : 'All settled',
          outstanding > 0 ? '#dc5252' : '#15966a'
        )}
      </div>

      <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {tabBtn('overview', 'Overview')}
        {tabBtn('shops', 'Shops Directory')}
        {tabBtn('bills', `Bills (${bills.length})`)}
        {tabBtn('payments', `Payments (${payments.length})`)}
        {tabBtn('reports', 'Reports & Export')}
      </div>

      {tab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
          <div style={panel}>
            <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 14, color: '#0f172a' }}>Recent Activity</div>
            {recent.length ? (
              recent.map((t, i) => (
                <div
                  key={`${t.shopId}-${t.id}-${i}`}
                  onClick={() => onOpenShop(t.shopId)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 6px',
                    borderBottom: i < recent.length - 1 ? '1px solid #f1f5f9' : 'none',
                    cursor: 'pointer',
                    borderRadius: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                      {t.shopName}
                      {t.customerName ? ` · ${t.customerName}` : ''}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      {t.isPayment ? 'Payment received' : 'New bill'} · {t.date}
                    </div>
                  </div>
                  <div
                    style={{
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: t.isPayment ? '#15966a' : '#0f172a',
                    }}
                  >
                    {t.isPayment ? '−' : ''}
                    {money(t.total, formatMoney)}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ color: '#64748b', fontSize: 13, padding: '16px 0' }}>
                No activity for this period yet.
              </div>
            )}
          </div>

          <div style={panel}>
            <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 12, color: '#0f172a' }}>
              Sales &amp; Collection Summary
            </div>
            {[
              ['Bills total', sales, '#2563eb'],
              ['Payments received', collected, '#15966a'],
              ['Outstanding balance', Math.max(0, outstanding), '#dc5252'],
            ].map(([label, val, barColor]) => (
              <div key={label} style={{ margin: '16px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>{label}</span>
                  <b style={{ fontVariantNumeric: 'tabular-nums' }}>{money(val, formatMoney)}</b>
                </div>
                <div style={{ height: 9, background: '#edf2f8', borderRadius: 9, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(100, sales > 0 ? (Math.max(0, val) / sales) * 100 : 0)}%`,
                      background: barColor,
                      borderRadius: 9,
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'shops' && (
        <div style={panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <b style={{ fontSize: 15 }}>Shop Ledgers Directory</b>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search shop name..."
              style={{
                border: '1px solid #dbe3ee',
                borderRadius: 9,
                padding: '8px 12px',
                minWidth: 210,
                fontSize: 13,
              }}
            />
          </div>
          {filteredShops.map((s) => {
            const bal = (s.transactions || []).reduce(
              (a, t) => a + (t.isPayment ? -(Number(t.total) || 0) : Number(t.total) || 0),
              0
            );
            return (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '13px 4px',
                  borderBottom: '1px solid #edf1f6',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <b style={{ fontSize: 14 }}>{s.name}</b>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {(s.transactions || []).length} ledger entries
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <b style={{ color: bal > 0 ? '#dc5252' : '#15966a', fontVariantNumeric: 'tabular-nums' }}>
                    {money(bal, formatMoney)}
                  </b>
                  <button
                    type="button"
                    onClick={() => onOpenShop(s.id)}
                    style={{
                      border: '1px solid #bfdbfe',
                      background: '#eff6ff',
                      color: '#2563eb',
                      borderRadius: 8,
                      padding: '6px 12px',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    View ledger →
                  </button>
                </div>
              </div>
            );
          })}
          {!filteredShops.length && (
            <p style={{ color: '#64748b', fontSize: 13, margin: '12px 0 0' }}>No matching shops.</p>
          )}
        </div>
      )}

      {tab === 'bills' && (
        <div style={panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <b style={{ fontSize: 15 }}>Bills &amp; Invoices</b>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                value={txnSearch}
                onChange={(e) => setTxnSearch(e.target.value)}
                placeholder="Search item, shop, customer..."
                style={{ border: '1px solid #dbe3ee', borderRadius: 8, padding: '7px 11px', fontSize: 13 }}
              />
              <button
                type="button"
                onClick={() => exportCsv(filterTransactions(bills), 'khatavision-bills.csv')}
                style={{ border: '1px solid #dbe3ee', borderRadius: 8, padding: '8px 12px', background: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
              >
                ↓ Export CSV
              </button>
            </div>
          </div>
          {renderTable(bills)}
        </div>
      )}

      {tab === 'payments' && (
        <div style={panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <b style={{ fontSize: 15 }}>Payment History</b>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                value={txnSearch}
                onChange={(e) => setTxnSearch(e.target.value)}
                placeholder="Search customer, shop, date..."
                style={{ border: '1px solid #dbe3ee', borderRadius: 8, padding: '7px 11px', fontSize: 13 }}
              />
              <button
                type="button"
                onClick={() => exportCsv(filterTransactions(payments), 'khatavision-payments.csv')}
                style={{ border: '1px solid #dbe3ee', borderRadius: 8, padding: '8px 12px', background: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
              >
                ↓ Export CSV
              </button>
            </div>
          </div>
          {renderTable(payments)}
        </div>
      )}

      {tab === 'reports' && (
        <div style={panel}>
          <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 8 }}>Reports &amp; Data Export</div>
          <p style={{ fontSize: 13, color: '#64748b', marginTop: 0 }}>
            Summary calculated from all recorded ledger entries for the selected period. Download CSV exports or print a PDF summary.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, margin: '16px 0' }}>
            {[
              ['Bills', bills.length],
              ['Payments', payments.length],
              ['Shops', shops.length],
              ['Outstanding', money(outstanding, formatMoney)],
            ].map(([k, v]) => (
              <div key={k} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: 14, borderRadius: 10 }}>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>{k}</div>
                <b style={{ fontSize: 18, color: '#0f172a' }}>{v}</b>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="kv-btn-primary"
              onClick={() => exportCsv(periodRows, 'khatavision-full-ledger.csv')}
              style={{
                border: 0,
                borderRadius: 9,
                padding: '10px 16px',
                background: '#2563eb',
                color: '#fff',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              ↓ Download Full Ledger CSV
            </button>
            <button
              type="button"
              className="kv-btn-soft"
              onClick={() => window.print()}
              style={{
                border: '1px solid #dbe3ee',
                borderRadius: 9,
                padding: '10px 16px',
                background: '#fff',
                color: '#334155',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
