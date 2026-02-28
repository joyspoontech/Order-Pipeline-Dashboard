'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
    RefreshCw, TrendingUp, ShoppingCart, DollarSign,
    BarChart3, MapPin, Package, Filter, X, Download,
    AlertTriangle, ArrowUp, ArrowDown, Minus,
} from 'lucide-react';

/* ────────────────────────── Types ────────────────────────── */
interface SheetInfo { name: string; rows: number }
interface FilterOptions { channels: string[]; orderTypes: string[]; statuses: string[]; states: string[]; payments: string[]; qComChannels: string[] }
interface Filters { channel: string; orderType: string; status: string; state: string; payment: string; qcom: string }

interface SalesData {
    sheetName: string; totalRows: number; filteredRows: number; filterOptions: FilterOptions;
    summary: { totalOrders: number; totalRevenue: number; totalUnits: number; avgOrderValue: number; uniqueSKUs: number };
    retailVsBulk: { retail: { orders: number; revenue: number }; bulk: { orders: number; revenue: number } };
    payment: { prepaid: number; cod: number };
    channels: { name: string; orders: number; revenue: number; units: number }[];
    topProducts: { name: string; sku: string; units: number; revenue: number; orders: number; rpu: number }[];
    productMix: { name: string; sku: string; revenue: number; pct: number }[];
    topStates: { name: string; orders: number; revenue: number }[];
    dailyTrend: { date: string; orders: number; revenue: number; units: number }[];
    channelTopProducts: { channel: string; products: { name: string; sku: string; units: number; revenue: number; orders: number }[] }[];
    statusBreakdown: Record<string, number>;
    qComBreakdown: { name: string; orders: number; revenue: number; units: number }[];
    qComTopProducts: { channel: string; products: { name: string; sku: string; units: number; revenue: number; orders: number }[] }[];
    cancellation: {
        total: number; revenue: number; rate: number;
        byChannel: { name: string; cancelled: number; total: number; rate: number }[];
        topProducts: { name: string; sku: string; units: number; orders: number }[];
    };
    channelGrowth?: { name: string; currentRev: number; prevRev: number; growthPct: number }[];
    stockVelocity?: {
        sku: string; name: string; closingStock: number;
        dailyVelocity: number; daysRemaining: number | null;
        alert: 'critical' | 'warning' | 'ok' | 'no-sales';
    }[];
}

const EMPTY_FILTERS: Filters = { channel: '', orderType: '', status: '', state: '', payment: '', qcom: '' };
const cardStyle: React.CSSProperties = { background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: 16 };
const selectStyle: React.CSSProperties = { padding: '6px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text-primary)', fontSize: 12, cursor: 'pointer', minWidth: 120, maxWidth: 180 };
const formatCurrency = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });

const CHANNEL_COLORS: Record<string, string> = {
    'Shopify': '#96bf48', 'Amazon.in': '#ff9900', 'CRED-API': '#cc0066', 'Smytten': '#4a90d9',
    'Flipkart': '#2874f0', 'Flipkart (Q-Com)': '#2874f0', 'Swiggy': '#fc8019', 'Zepto': '#8b3dff',
    'BigBasket': '#84c225', 'B2B': '#3b82f6', 'Offline': '#6b7280',
};
const getChannelColor = (name: string) => CHANNEL_COLORS[name] || 'var(--color-primary)';

const DONUT_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#84cc16', '#f97316', '#6366f1', '#94a3b8'];

/* ────────────────────────── Component ────────────────────── */
export function SalesTab() {
    const [sheets, setSheets] = useState<SheetInfo[]>([]);
    const [selectedSheet, setSelectedSheet] = useState('');
    const [compareSheet, setCompareSheet] = useState('');
    const [data, setData] = useState<SalesData | null>(null);
    const [loading, setLoading] = useState(false);
    const [loadingSheets, setLoadingSheets] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
    const [showFilters, setShowFilters] = useState(false);
    const [subTab, setSubTab] = useState<'overview' | 'details' | 'qcommerce'>('overview');
    const debounceRef = useRef<NodeJS.Timeout>(null);

    useEffect(() => {
        setLoadingSheets(true);
        fetch('/api/sales').then(r => r.json()).then(d => {
            if (d.sheets) { setSheets(d.sheets); if (d.sheets.length > 0) setSelectedSheet(d.sheets[0].name); }
        }).catch(() => setError('Failed to load sheets')).finally(() => setLoadingSheets(false));
    }, []);

    const buildUrl = useCallback(() => {
        if (!selectedSheet) return '';
        const p = new URLSearchParams({ sheet: selectedSheet });
        if (filters.channel) p.set('channel', filters.channel);
        if (filters.orderType) p.set('orderType', filters.orderType);
        if (filters.status) p.set('status', filters.status);
        if (filters.state) p.set('state', filters.state);
        if (filters.payment) p.set('payment', filters.payment);
        if (filters.qcom) p.set('qcom', filters.qcom);
        if (compareSheet) p.set('compareSheet', compareSheet);
        return `/api/sales?${p.toString()}`;
    }, [selectedSheet, filters, compareSheet]);

    const fetchSalesData = useCallback(() => {
        const url = buildUrl();
        if (!url) return;
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            setLoading(true); setError(null);
            fetch(url).then(r => r.json()).then(d => { if (d.error) setError(d.error); else setData(d); })
                .catch(() => setError('Failed to load sales data')).finally(() => setLoading(false));
        }, 200);
    }, [buildUrl]);

    useEffect(() => { fetchSalesData(); }, [fetchSalesData]);

    const activeFilterCount = Object.values(filters).filter(Boolean).length;
    const clearFilters = () => setFilters(EMPTY_FILTERS);
    const updateFilter = (key: keyof Filters, val: string) => setFilters(prev => ({ ...prev, [key]: val }));

    // CSV Export
    const exportCSV = () => {
        if (!data) return;
        const lines: string[] = [];
        // Summary
        lines.push('=== SALES SUMMARY ===');
        lines.push(`Sheet,${data.sheetName}`);
        lines.push(`Total Orders,${data.summary.totalOrders}`);
        lines.push(`Total Revenue,${data.summary.totalRevenue}`);
        lines.push(`Total Units,${data.summary.totalUnits}`);
        lines.push(`Avg Order Value,${data.summary.avgOrderValue}`);
        lines.push('');
        // Channels
        lines.push('=== CHANNELS ===');
        lines.push('Channel,Orders,Revenue,Units');
        data.channels.forEach(c => lines.push(`${c.name},${c.orders},${c.revenue},${c.units}`));
        lines.push('');
        // Top Products
        lines.push('=== TOP PRODUCTS ===');
        lines.push('Product,SKU,Units,Revenue,Orders,RPU');
        data.topProducts.forEach(p => lines.push(`"${p.name}",${p.sku},${p.units},${p.revenue},${p.orders},${p.rpu}`));
        lines.push('');
        // States
        lines.push('=== TOP STATES ===');
        lines.push('State,Orders,Revenue');
        data.topStates.forEach(s => lines.push(`${s.name},${s.orders},${s.revenue}`));
        lines.push('');
        // Cancellation
        if (data.cancellation.total > 0) {
            lines.push('=== CANCELLATION ANALYSIS ===');
            lines.push(`Total Cancelled,${data.cancellation.total}`);
            lines.push(`Cancellation Rate,${data.cancellation.rate}%`);
            lines.push('Channel,Cancelled,Total,Rate');
            data.cancellation.byChannel.forEach(c => lines.push(`${c.name},${c.cancelled},${c.total},${c.rate}%`));
        }
        lines.push('');
        // Stock velocity
        if (data.stockVelocity) {
            lines.push('=== STOCK VELOCITY ===');
            lines.push('SKU,Product,Stock,Daily Velocity,Days Remaining,Alert');
            data.stockVelocity.forEach(s => lines.push(`${s.sku},"${s.name}",${s.closingStock},${s.dailyVelocity},${s.daysRemaining ?? 'N/A'},${s.alert}`));
        }

        const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `sales_${data.sheetName}_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click(); URL.revokeObjectURL(url);
    };

    if (loadingSheets) return <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>Loading sheets...</div>;

    return (
        <div>
            {/* ─── Toolbar ──────────────────────────────────────── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                <select value={selectedSheet} onChange={e => { setSelectedSheet(e.target.value); setFilters(EMPTY_FILTERS); setCompareSheet(''); }}
                    style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text-primary)', fontSize: 14, fontWeight: 600, cursor: 'pointer', minWidth: 160 }}>
                    {sheets.map(s => <option key={s.name} value={s.name}>{s.name} ({s.rows - 1} orders)</option>)}
                </select>

                <button onClick={() => setShowFilters(!showFilters)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', border: `1px solid ${activeFilterCount > 0 ? '#3b82f6' : 'var(--color-border)'}`, borderRadius: 'var(--radius-sm)', background: activeFilterCount > 0 ? '#3b82f610' : 'var(--color-surface)', color: activeFilterCount > 0 ? '#3b82f6' : 'var(--color-text-secondary)', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                    <Filter size={14} /> Filters {activeFilterCount > 0 && <span style={{ background: '#3b82f6', color: '#fff', borderRadius: 10, padding: '1px 7px', fontSize: 11, fontWeight: 700 }}>{activeFilterCount}</span>}
                </button>

                {activeFilterCount > 0 && <button onClick={clearFilters} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 10px', border: '1px solid #ef4444', borderRadius: 'var(--radius-sm)', background: '#ef444410', color: '#ef4444', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}><X size={12} /> Clear</button>}

                <button onClick={fetchSalesData} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', background: 'var(--color-surface)', color: 'var(--color-text-secondary)', cursor: loading ? 'wait' : 'pointer', fontSize: 13 }}>
                    <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
                </button>

                <button onClick={exportCSV} disabled={!data} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', border: '1px solid #10b981', borderRadius: 'var(--radius-sm)', background: '#10b98110', color: '#10b981', cursor: data ? 'pointer' : 'not-allowed', fontSize: 13, fontWeight: 600 }}>
                    <Download size={14} /> Export CSV
                </button>

                {/* MoM comparison selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto' }}>
                    <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>vs</span>
                    <select value={compareSheet} onChange={e => setCompareSheet(e.target.value)}
                        style={{ ...selectStyle, maxWidth: 140, fontSize: 11 }}>
                        <option value="">No comparison</option>
                        {sheets.filter(s => s.name !== selectedSheet).map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
                    </select>
                </div>

                {data && <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Showing {data.filteredRows.toLocaleString()} of {data.totalRows.toLocaleString()} rows</span>}
            </div>

            {/* ─── Filter Bar ───────────────────────────────────── */}
            {showFilters && data?.filterOptions && (
                <div style={{ ...cardStyle, marginBottom: 16, padding: 14, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end', borderColor: '#3b82f630' }}>
                    <FilterSelect label="Channel (MP)" value={filters.channel} options={data.filterOptions.channels} onChange={v => updateFilter('channel', v)} />
                    <FilterSelect label="Order Type" value={filters.orderType} options={data.filterOptions.orderTypes} onChange={v => updateFilter('orderType', v)} />
                    <FilterSelect label="Order Status" value={filters.status} options={data.filterOptions.statuses} onChange={v => updateFilter('status', v)} />
                    <FilterSelect label="State" value={filters.state} options={data.filterOptions.states} onChange={v => updateFilter('state', v)} />
                    <FilterSelect label="Payment Mode" value={filters.payment} options={data.filterOptions.payments} onChange={v => updateFilter('payment', v)} />
                    <FilterSelect label="Q-Commerce" value={filters.qcom} options={data.filterOptions.qComChannels} onChange={v => updateFilter('qcom', v)} />
                    {activeFilterCount > 0 && (
                        <div style={{ width: '100%', display: 'flex', flexWrap: 'wrap', gap: 6, paddingTop: 6, borderTop: '1px solid var(--color-border)' }}>
                            {Object.entries(filters).map(([key, val]) => {
                                if (!val) return null;
                                const labels: Record<string, string> = { channel: 'Channel', orderType: 'Type', status: 'Status', state: 'State', payment: 'Payment', qcom: 'Q-Com' };
                                return <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, background: '#3b82f615', border: '1px solid #3b82f630', color: '#3b82f6', fontSize: 11, fontWeight: 600 }}>
                                    {labels[key]}: {val} <X size={10} style={{ cursor: 'pointer', opacity: 0.7 }} onClick={() => updateFilter(key as keyof Filters, '')} />
                                </span>;
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* ─── Sub-tab Navigation ──────────────────────── */}
            <div style={{ display: 'flex', gap: 0, marginBottom: 16, borderBottom: '2px solid var(--color-border)' }}>
                {(['overview', 'details', 'qcommerce'] as const).map(tab => (
                    <button key={tab} onClick={() => setSubTab(tab)} style={{
                        padding: '10px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                        border: 'none', borderBottom: `3px solid ${subTab === tab ? '#3b82f6' : 'transparent'}`,
                        background: 'transparent', color: subTab === tab ? '#3b82f6' : 'var(--color-text-muted)',
                        textTransform: 'uppercase', letterSpacing: '0.05em', transition: 'all 0.2s',
                        marginBottom: -2,
                    }}>
                        {tab === 'overview' ? '📊 Overview' : tab === 'details' ? '📋 Details' : '🚀 Q-Commerce'}
                    </button>
                ))}
            </div>

            {error && <div style={{ color: '#ef4444', padding: 12, marginBottom: 16, background: '#ef444410', borderRadius: 'var(--radius-sm)' }}>{error}</div>}
            {loading && <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>Loading sales data...</div>}

            {!loading && data && (
                <>
                    {/* ═══════════════════ OVERVIEW TAB ═══════════════════ */}
                    {subTab === 'overview' && (<>
                        {/* ─── Summary Cards ─────────────────────────── */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
                            <StatCard icon={<ShoppingCart size={18} />} label="Total Orders" value={data.summary.totalOrders.toLocaleString()} color="#3b82f6" />
                            <StatCard icon={<DollarSign size={18} />} label="Revenue" value={formatCurrency(data.summary.totalRevenue)} color="#10b981" />
                            <StatCard icon={<Package size={18} />} label="Units Sold" value={data.summary.totalUnits.toLocaleString()} color="#f59e0b" />
                            <StatCard icon={<TrendingUp size={18} />} label="Avg Order" value={formatCurrency(data.summary.avgOrderValue)} color="#8b5cf6" />
                            <StatCard icon={<BarChart3 size={18} />} label="Unique SKUs" value={data.summary.uniqueSKUs.toString()} color="#ec4899" />
                        </div>

                        {/* Retail/Bulk + Payment + Cancellation Rate */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 20 }}>
                            <div style={cardStyle}>
                                <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>🏪 Retail vs Bulk</h3>
                                <div style={{ display: 'flex', gap: 16 }}>
                                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 600 }}>Retail (B2C)</div><div style={{ fontSize: 16, fontWeight: 800, color: '#10b981' }}>{data.retailVsBulk.retail.orders.toLocaleString()}</div><div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{formatCurrency(data.retailVsBulk.retail.revenue)}</div></div>
                                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 600 }}>Bulk (B2B)</div><div style={{ fontSize: 16, fontWeight: 800, color: '#3b82f6' }}>{data.retailVsBulk.bulk.orders.toLocaleString()}</div><div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{formatCurrency(data.retailVsBulk.bulk.revenue)}</div></div>
                                </div>
                            </div>
                            <div style={cardStyle}>
                                <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>💳 Payment Split</h3>
                                <div style={{ display: 'flex', gap: 16 }}>
                                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 600 }}>Prepaid</div><div style={{ fontSize: 16, fontWeight: 800, color: '#10b981' }}>{data.payment.prepaid.toLocaleString()}</div></div>
                                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 600 }}>COD</div><div style={{ fontSize: 16, fontWeight: 800, color: '#f59e0b' }}>{data.payment.cod.toLocaleString()}</div></div>
                                </div>
                            </div>
                            <div style={cardStyle}>
                                <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>❌ Cancellations</h3>
                                <div style={{ display: 'flex', gap: 16 }}>
                                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 600 }}>Cancelled</div><div style={{ fontSize: 16, fontWeight: 800, color: '#ef4444' }}>{data.cancellation.total.toLocaleString()}</div></div>
                                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 600 }}>Rate</div><div style={{ fontSize: 16, fontWeight: 800, color: data.cancellation.rate > 5 ? '#ef4444' : '#10b981' }}>{data.cancellation.rate}%</div></div>
                                </div>
                            </div>
                        </div>

                        {/* ─── Stock Velocity & Reorder Alerts ──────── */}
                        {data.stockVelocity && data.stockVelocity.length > 0 && (() => {
                            const alerts = data.stockVelocity.filter(s => s.alert === 'critical' || s.alert === 'warning');
                            return (
                                <div style={{ ...cardStyle, marginBottom: 20, borderColor: alerts.length > 0 ? '#ef444440' : 'var(--color-border)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                        <h3 style={{ fontSize: 14, fontWeight: 700 }}>
                                            📦 Stock vs Sales Velocity
                                            {alerts.length > 0 && <span style={{ marginLeft: 8, padding: '2px 8px', borderRadius: 10, background: '#ef444420', color: '#ef4444', fontSize: 11, fontWeight: 700 }}>
                                                <AlertTriangle size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />{alerts.length} Reorder Alert{alerts.length > 1 ? 's' : ''}
                                            </span>}
                                        </h3>
                                    </div>
                                    <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                            <thead>
                                                <tr style={{ borderBottom: '2px solid var(--color-border)' }}>
                                                    <th style={{ textAlign: 'left', padding: '6px 8px', color: 'var(--color-text-muted)', fontWeight: 600, fontSize: 10 }}>Alert</th>
                                                    <th style={{ textAlign: 'left', padding: '6px 8px', color: 'var(--color-text-muted)', fontWeight: 600, fontSize: 10 }}>SKU</th>
                                                    <th style={{ textAlign: 'left', padding: '6px 8px', color: 'var(--color-text-muted)', fontWeight: 600, fontSize: 10 }}>Product</th>
                                                    <th style={{ textAlign: 'right', padding: '6px 8px', color: 'var(--color-text-muted)', fontWeight: 600, fontSize: 10 }}>Stock</th>
                                                    <th style={{ textAlign: 'right', padding: '6px 8px', color: 'var(--color-text-muted)', fontWeight: 600, fontSize: 10 }}>Daily Velocity</th>
                                                    <th style={{ textAlign: 'right', padding: '6px 8px', color: 'var(--color-text-muted)', fontWeight: 600, fontSize: 10 }}>Days Left</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {data.stockVelocity.slice(0, 20).map(s => {
                                                    const alertConfig = { critical: { bg: '#ef444415', color: '#ef4444', icon: '🔴' }, warning: { bg: '#f59e0b15', color: '#f59e0b', icon: '🟡' }, ok: { bg: '', color: '#10b981', icon: '🟢' }, 'no-sales': { bg: '', color: 'var(--color-text-muted)', icon: '⚪' } };
                                                    const ac = alertConfig[s.alert];
                                                    return (
                                                        <tr key={s.sku} style={{ borderBottom: '1px solid var(--color-border)', background: ac.bg }}>
                                                            <td style={{ padding: '6px 8px', fontSize: 14 }}>{ac.icon}</td>
                                                            <td style={{ padding: '6px 8px', fontWeight: 600, color: 'var(--color-text-primary)', fontFamily: 'monospace', fontSize: 11 }}>{s.sku}</td>
                                                            <td style={{ padding: '6px 8px', color: 'var(--color-text-primary)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</td>
                                                            <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>{s.closingStock.toLocaleString()}</td>
                                                            <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600, color: ac.color }}>{s.dailyVelocity}/day</td>
                                                            <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 800, color: ac.color }}>{s.daysRemaining !== null ? `${s.daysRemaining}d` : '—'}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            );
                        })()}

                        {/* ─── Product Mix Donut + Channel Growth ───── */}
                        <div style={{ display: 'grid', gridTemplateColumns: data.channelGrowth ? '1fr 1fr' : '1fr', gap: 12, marginBottom: 20 }}>
                            {/* Product Mix */}
                            {data.productMix.length > 0 && (
                                <div style={cardStyle}>
                                    <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>🍩 Product Mix (Revenue)</h3>
                                    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                                        <div style={{
                                            width: 140, height: 140, borderRadius: '50%', flexShrink: 0,
                                            background: `conic-gradient(${data.productMix.map((p, i) => {
                                                const start = data.productMix.slice(0, i).reduce((s, x) => s + x.pct, 0);
                                                return `${DONUT_COLORS[i % DONUT_COLORS.length]} ${start}% ${start + p.pct}%`;
                                            }).join(', ')})`,
                                            position: 'relative',
                                        }}>
                                            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 80, height: 80, borderRadius: '50%', background: 'var(--color-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
                                                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-text-primary)' }}>{formatCurrency(data.summary.totalRevenue)}</div>
                                                <div style={{ fontSize: 9, color: 'var(--color-text-muted)' }}>Total</div>
                                            </div>
                                        </div>
                                        <div style={{ flex: 1, fontSize: 11 }}>
                                            {data.productMix.map((p, i) => (
                                                <div key={p.sku || p.name} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 0' }}>
                                                    <span style={{ width: 8, height: 8, borderRadius: 2, background: DONUT_COLORS[i % DONUT_COLORS.length], flexShrink: 0 }} />
                                                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--color-text-primary)' }}>{p.name}</span>
                                                    <span style={{ fontWeight: 700, color: 'var(--color-text-muted)' }}>{p.pct}%</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Channel Growth (MoM) */}
                            {data.channelGrowth && data.channelGrowth.length > 0 && (
                                <div style={cardStyle}>
                                    <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>📈 Channel Growth ({selectedSheet} vs {compareSheet})</h3>
                                    {data.channelGrowth.map(cg => {
                                        const maxRev = Math.max(...data.channelGrowth!.map(x => Math.max(x.currentRev, x.prevRev))) || 1;
                                        return (
                                            <div key={cg.name} style={{ marginBottom: 10 }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                                    <span style={{ fontWeight: 600, fontSize: 12, color: 'var(--color-text-primary)' }}>{cg.name}</span>
                                                    <span style={{ fontSize: 11, fontWeight: 700, color: cg.growthPct > 0 ? '#10b981' : cg.growthPct < 0 ? '#ef4444' : 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 2 }}>
                                                        {cg.growthPct > 0 ? <ArrowUp size={11} /> : cg.growthPct < 0 ? <ArrowDown size={11} /> : <Minus size={11} />}
                                                        {cg.growthPct > 0 ? '+' : ''}{cg.growthPct}%
                                                    </span>
                                                </div>
                                                <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: 20 }}>
                                                    <div style={{ flex: 1 }}>
                                                        <div style={{ height: 8, background: '#93c5fd', borderRadius: 2, width: `${(cg.prevRev / maxRev) * 100}%`, marginBottom: 2 }} title={`Previous: ${formatCurrency(cg.prevRev)}`} />
                                                        <div style={{ height: 8, background: '#3b82f6', borderRadius: 2, width: `${(cg.currentRev / maxRev) * 100}%` }} title={`Current: ${formatCurrency(cg.currentRev)}`} />
                                                    </div>
                                                    <span style={{ fontSize: 10, color: 'var(--color-text-muted)', minWidth: 60, textAlign: 'right' }}>{formatCurrency(cg.currentRev)}</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    <div style={{ display: 'flex', gap: 12, marginTop: 8, fontSize: 10, color: 'var(--color-text-muted)' }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 6, background: '#93c5fd', borderRadius: 2 }} />{compareSheet}</span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 6, background: '#3b82f6', borderRadius: 2 }} />{selectedSheet}</span>
                                    </div>
                                </div>
                            )}
                        </div>

                    </>)}

                    {/* ═══════════════════ DETAILS TAB ═══════════════════ */}
                    {subTab === 'details' && (<>
                        {/* ─── Channel Breakdown ─────────────────────── */}
                        {data.channels.length > 0 && (
                            <div style={{ ...cardStyle, marginBottom: 20 }}>
                                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>📊 Channel Breakdown</h3>
                                {data.channels.map(ch => {
                                    const maxRev = data.channels[0]?.revenue || 1;
                                    return (
                                        <div key={ch.name} style={{ padding: '8px 0', borderBottom: '1px solid var(--color-border)', cursor: 'pointer' }} onClick={() => updateFilter('channel', filters.channel === ch.name ? '' : ch.name)}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                                <span style={{ fontWeight: 700, fontSize: 13, color: filters.channel === ch.name ? getChannelColor(ch.name) : 'var(--color-text-primary)' }}>{ch.name}{filters.channel === ch.name && ' ✓'}</span>
                                                <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{ch.orders.toLocaleString()} orders · {formatCurrency(ch.revenue)}</span>
                                            </div>
                                            <div style={{ height: 4, background: 'var(--color-border)', borderRadius: 2, overflow: 'hidden' }}><div style={{ height: '100%', width: `${(ch.revenue / maxRev) * 100}%`, background: getChannelColor(ch.name), borderRadius: 2 }} /></div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* ─── Top Products with RPU ─────────────────── */}
                        {data.topProducts.length > 0 && (
                            <div style={{ ...cardStyle, marginBottom: 20 }}>
                                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>🏆 Top Products</h3>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                    <thead>
                                        <tr style={{ borderBottom: '2px solid var(--color-border)' }}>
                                            {['#', 'Product', 'Units', 'Revenue', 'Orders', 'RPU'].map(h => (
                                                <th key={h} style={{ textAlign: h === '#' || h === 'Product' ? 'left' : 'right', padding: '6px 0', color: 'var(--color-text-muted)', fontWeight: 600, fontSize: 11 }}>{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.topProducts.map((p, i) => (
                                            <tr key={p.sku || i} style={{ borderBottom: '1px solid var(--color-border)' }}>
                                                <td style={{ padding: '6px 4px 6px 0', fontWeight: 700, color: 'var(--color-text-muted)', width: 28 }}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`}</td>
                                                <td style={{ padding: '6px 0', fontWeight: 500, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name || p.sku}{p.sku && <span style={{ color: 'var(--color-text-muted)', fontSize: 11, marginLeft: 6 }}>{p.sku}</span>}</td>
                                                <td style={{ padding: '6px 0', textAlign: 'right', fontWeight: 700 }}>{p.units.toLocaleString()}</td>
                                                <td style={{ padding: '6px 0', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{formatCurrency(p.revenue)}</td>
                                                <td style={{ padding: '6px 0', textAlign: 'right', color: 'var(--color-text-muted)' }}>{p.orders}</td>
                                                <td style={{ padding: '6px 0', textAlign: 'right', fontWeight: 700, color: '#8b5cf6' }}>{formatCurrency(p.rpu)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* ─── Cancellation Analysis ────────────────── */}
                        {data.cancellation.total > 0 && (
                            <div style={{ ...cardStyle, marginBottom: 20, borderColor: '#ef444430' }}>
                                <h3 style={{ fontSize: 14, fontWeight: 700, color: '#ef4444', marginBottom: 12 }}>⚠️ Cancellation Analysis</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                                    <div>
                                        <h4 style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 8 }}>By Channel</h4>
                                        {data.cancellation.byChannel.map(c => (
                                            <div key={c.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--color-border)', fontSize: 12 }}>
                                                <span style={{ fontWeight: 600 }}>{c.name}</span>
                                                <span><span style={{ color: '#ef4444', fontWeight: 700 }}>{c.cancelled}</span> / {c.total} <span style={{ color: 'var(--color-text-muted)' }}>({c.rate}%)</span></span>
                                            </div>
                                        ))}
                                    </div>
                                    <div>
                                        <h4 style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 8 }}>Most Cancelled Products</h4>
                                        {data.cancellation.topProducts.slice(0, 5).map((p, i) => (
                                            <div key={p.sku || i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--color-border)', fontSize: 12 }}>
                                                <span style={{ fontWeight: 500, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name || p.sku}</span>
                                                <span style={{ color: '#ef4444', fontWeight: 700 }}>{p.orders} cancelled</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ─── Top States ────────────────────────────── */}
                        {data.topStates.length > 0 && (
                            <div style={{ ...cardStyle, marginBottom: 20 }}>
                                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}><MapPin size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />Top States</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 8 }}>
                                    {data.topStates.map(s => (
                                        <div key={s.name} style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: `1px solid ${filters.state === s.name ? '#3b82f6' : 'var(--color-border)'}`, background: filters.state === s.name ? '#3b82f608' : 'transparent', cursor: 'pointer' }} onClick={() => updateFilter('state', filters.state === s.name ? '' : s.name)}>
                                            <div style={{ fontWeight: 600, fontSize: 12 }}>{s.name}</div>
                                            <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{s.orders} orders · {formatCurrency(s.revenue)}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* ─── Status Breakdown ──────────────────────── */}
                        {Object.keys(data.statusBreakdown).length > 0 && (
                            <div style={{ ...cardStyle, marginBottom: 20 }}>
                                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>📋 Order Status</h3>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                    {Object.entries(data.statusBreakdown).sort((a, b) => b[1] - a[1]).map(([status, count]) => {
                                        const sc: Record<string, string> = { Shipped: '#3b82f6', Delivered: '#10b981', Cancelled: '#ef4444', Confirmed: '#f59e0b', Printed: '#8b5cf6' };
                                        const c = sc[status] || '#6b7280'; const isActive = filters.status === status;
                                        return <div key={status} style={{ padding: '6px 12px', borderRadius: 'var(--radius-sm)', border: `1px solid ${isActive ? c : 'var(--color-border)'}`, background: isActive ? `${c}10` : 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => updateFilter('status', isActive ? '' : status)}>
                                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: c }} /><span style={{ fontWeight: 600, fontSize: 12 }}>{status}</span><span style={{ fontWeight: 700, fontSize: 12, color: c }}>{count.toLocaleString()}</span>
                                        </div>;
                                    })}
                                </div>
                            </div>
                        )}

                        {/* ─── Channel-wise Top SKUs ─────────────────── */}
                        {data.channelTopProducts.length > 0 && (
                            <div style={{ marginBottom: 20 }}>
                                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>🏪 Channel-wise Top SKUs</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 14 }}>
                                    {data.channelTopProducts.map(cp => (
                                        <div key={cp.channel} style={{ ...cardStyle, borderLeft: `4px solid ${getChannelColor(cp.channel)}` }}>
                                            <h4 style={{ fontSize: 13, fontWeight: 700, color: getChannelColor(cp.channel), marginBottom: 10 }}>{cp.channel}</h4>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                                <tbody>{cp.products.map((p, i) => (
                                                    <tr key={p.sku || i} style={{ borderBottom: '1px solid var(--color-border)' }}>
                                                        <td style={{ padding: '5px 0', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><span style={{ marginRight: 4 }}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}</span>{p.name || p.sku}</td>
                                                        <td style={{ padding: '5px 0', textAlign: 'right', fontWeight: 700 }}>{p.units}</td>
                                                        <td style={{ padding: '5px 0', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{formatCurrency(p.revenue)}</td>
                                                    </tr>
                                                ))}</tbody>
                                            </table>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}


                        {/* ─── Daily Trend ───────────────────────────── */}
                        {data.dailyTrend.length > 0 && (() => {
                            const maxO = Math.max(...data.dailyTrend.map(x => x.orders));
                            const bw = Math.max(18, Math.floor(900 / data.dailyTrend.length));
                            return (
                                <div style={{ ...cardStyle, marginBottom: 20 }}>
                                    <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>📈 Daily Order Trend</h3>
                                    <p style={{ fontSize: 11, color: 'var(--color-text-muted)', margin: '0 0 12px' }}>Hover a bar for details</p>
                                    <div style={{ display: 'flex', gap: 4 }}>
                                        <div style={{ width: 36, flexShrink: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: 9, color: 'var(--color-text-muted)', textAlign: 'right', paddingRight: 4, height: 200 }}>
                                            <span>{maxO}</span><span>{Math.round(maxO * 0.5)}</span><span>0</span>
                                        </div>
                                        <div style={{ flex: 1, overflowX: 'auto', overflowY: 'hidden' }}>
                                            <div style={{ width: bw * data.dailyTrend.length + 40, minWidth: '100%' }}>
                                                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 200, borderBottom: '1px solid var(--color-border)', position: 'relative' }}>
                                                    {[0.5].map(pct => <div key={pct} style={{ position: 'absolute', left: 0, right: 0, bottom: `${pct * 100}%`, borderBottom: '1px dashed var(--color-border)', opacity: 0.5 }} />)}
                                                    {data.dailyTrend.map(d => {
                                                        const h = maxO > 0 ? (d.orders / maxO) * 100 : 0;
                                                        return <div key={d.date} title={`${d.date}\n${d.orders} orders\n${formatCurrency(d.revenue)}\n${d.units} units`} style={{ flex: 1, height: `${Math.max(h, 2)}%`, background: h > 70 ? 'linear-gradient(180deg, #3b82f6, #1d4ed8)' : h > 30 ? 'linear-gradient(180deg, #60a5fa, #3b82f6)' : 'linear-gradient(180deg, #93c5fd, #60a5fa)', borderRadius: '3px 3px 0 0', cursor: 'pointer', minWidth: 12, maxWidth: 32 }} onMouseEnter={e => (e.currentTarget.style.opacity = '0.7')} onMouseLeave={e => (e.currentTarget.style.opacity = '1')} />;
                                                    })}
                                                </div>
                                                <div style={{ display: 'flex', gap: 2, marginTop: 4 }}>
                                                    {data.dailyTrend.map((d, i) => {
                                                        const show = data.dailyTrend.length <= 15 || i % Math.ceil(data.dailyTrend.length / 12) === 0;
                                                        return <div key={d.date} style={{ flex: 1, fontSize: 9, color: 'var(--color-text-muted)', textAlign: 'center', minWidth: 12, maxWidth: 32, overflow: 'hidden', whiteSpace: 'nowrap' }}>{show ? d.date.slice(5) : ''}</div>;
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                    </>)}

                    {/* ═══════════════════ Q-COMMERCE TAB ═══════════════════ */}
                    {subTab === 'qcommerce' && (<>
                        {data.qComBreakdown && data.qComBreakdown.length > 0 ? (() => {
                            const totalQOrders = data.qComBreakdown.reduce((s, q) => s + q.orders, 0);
                            const totalQRev = data.qComBreakdown.reduce((s, q) => s + q.revenue, 0);
                            const totalQUnits = data.qComBreakdown.reduce((s, q) => s + q.units, 0);
                            const qPctOfTotal = data.summary.totalOrders > 0 ? Math.round((totalQOrders / data.summary.totalOrders) * 1000) / 10 : 0;
                            return (<>
                                {/* Q-Com Summary */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
                                    <StatCard icon={<ShoppingCart size={18} />} label="Q-Com Orders" value={totalQOrders.toLocaleString()} color="#8b5cf6" />
                                    <StatCard icon={<DollarSign size={18} />} label="Q-Com Revenue" value={formatCurrency(totalQRev)} color="#10b981" />
                                    <StatCard icon={<Package size={18} />} label="Q-Com Units" value={totalQUnits.toLocaleString()} color="#f59e0b" />
                                    <StatCard icon={<TrendingUp size={18} />} label="% of Total Orders" value={`${qPctOfTotal}%`} color="#ec4899" />
                                    <StatCard icon={<BarChart3 size={18} />} label="Platforms" value={data.qComBreakdown.length.toString()} color="#3b82f6" />
                                </div>

                                {/* Platform Cards */}
                                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>🚀 Platform Breakdown</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12, marginBottom: 20 }}>
                                    {data.qComBreakdown.map(q => {
                                        const pct = totalQRev > 0 ? Math.round((q.revenue / totalQRev) * 1000) / 10 : 0;
                                        const aov = q.orders > 0 ? Math.round(q.revenue / q.orders) : 0;
                                        return (
                                            <div key={q.name} style={{ ...cardStyle, borderLeft: `4px solid ${getChannelColor(q.name)}`, padding: 14, cursor: 'pointer', background: filters.qcom === q.name ? `${getChannelColor(q.name)}08` : 'var(--color-surface)' }} onClick={() => updateFilter('qcom', filters.qcom === q.name ? '' : q.name)}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                                    <span style={{ fontSize: 14, fontWeight: 700, color: getChannelColor(q.name) }}>{q.name}{filters.qcom === q.name && ' ✓'}</span>
                                                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-text-muted)', background: 'var(--color-border)', padding: '2px 6px', borderRadius: 8 }}>{pct}%</span>
                                                </div>
                                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 6, fontSize: 11 }}>
                                                    <div><div style={{ color: 'var(--color-text-muted)', fontSize: 9, textTransform: 'uppercase' }}>Orders</div><div style={{ fontWeight: 700 }}>{q.orders.toLocaleString()}</div></div>
                                                    <div><div style={{ color: 'var(--color-text-muted)', fontSize: 9, textTransform: 'uppercase' }}>Revenue</div><div style={{ fontWeight: 700, color: '#10b981' }}>{formatCurrency(q.revenue)}</div></div>
                                                    <div><div style={{ color: 'var(--color-text-muted)', fontSize: 9, textTransform: 'uppercase' }}>Units</div><div style={{ fontWeight: 700 }}>{q.units.toLocaleString()}</div></div>
                                                    <div><div style={{ color: 'var(--color-text-muted)', fontSize: 9, textTransform: 'uppercase' }}>AOV</div><div style={{ fontWeight: 700, color: '#8b5cf6' }}>{formatCurrency(aov)}</div></div>
                                                </div>
                                                {/* Revenue share bar */}
                                                <div style={{ marginTop: 8, height: 4, background: 'var(--color-border)', borderRadius: 2, overflow: 'hidden' }}>
                                                    <div style={{ height: '100%', width: `${pct}%`, background: getChannelColor(q.name), borderRadius: 2, transition: 'width 0.3s' }} />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Platform-wise Top SKUs */}
                                {data.qComTopProducts && data.qComTopProducts.length > 0 && (
                                    <div style={{ marginBottom: 20 }}>
                                        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>🏆 Platform-wise Top Products</h3>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 14 }}>
                                            {data.qComTopProducts.map(cp => (
                                                <div key={cp.channel} style={{ ...cardStyle, borderLeft: `4px solid ${getChannelColor(cp.channel)}` }}>
                                                    <h4 style={{ fontSize: 13, fontWeight: 700, color: getChannelColor(cp.channel), marginBottom: 10 }}>{cp.channel}</h4>
                                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                                        <thead><tr style={{ borderBottom: '2px solid var(--color-border)' }}>
                                                            <th style={{ textAlign: 'left', padding: '4px 0', fontSize: 10, color: 'var(--color-text-muted)', fontWeight: 600 }}>Product</th>
                                                            <th style={{ textAlign: 'right', padding: '4px 0', fontSize: 10, color: 'var(--color-text-muted)', fontWeight: 600 }}>Units</th>
                                                            <th style={{ textAlign: 'right', padding: '4px 0', fontSize: 10, color: 'var(--color-text-muted)', fontWeight: 600 }}>Revenue</th>
                                                        </tr></thead>
                                                        <tbody>{cp.products.map((p, i) => (
                                                            <tr key={p.sku || i} style={{ borderBottom: '1px solid var(--color-border)' }}>
                                                                <td style={{ padding: '6px 0', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><span style={{ marginRight: 4 }}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}</span>{p.name || p.sku}</td>
                                                                <td style={{ padding: '6px 0', textAlign: 'right', fontWeight: 700 }}>{p.units}</td>
                                                                <td style={{ padding: '6px 0', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{formatCurrency(p.revenue)}</td>
                                                            </tr>
                                                        ))}</tbody>
                                                    </table>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>);
                        })() : (
                            <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)' }}>No Q-Commerce orders detected in this dataset.</div>
                        )}
                    </>)}
                </>
            )}
        </div>
    );
}

/* ────────────────────────── Sub-components ───────────────── */
function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
    return <div style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', background: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', color, flexShrink: 0 }}>{icon}</div>
        <div><div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>{label}</div><div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-text-primary)' }}>{value}</div></div>
    </div>;
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
    return <div>
        <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 3, textTransform: 'uppercase' }}>{label}</div>
        <select value={value} onChange={e => onChange(e.target.value)} style={{ ...selectStyle, borderColor: value ? '#3b82f6' : 'var(--color-border)', fontWeight: value ? 700 : 400 }}>
            <option value="">All</option>
            {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
        </select>
    </div>;
}
