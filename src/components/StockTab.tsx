'use client';

import { useState } from 'react';
import type { FGStockItem } from '@/types';
import {
    Search,
    Package,
    AlertTriangle,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
} from 'lucide-react';

interface StockTabProps {
    fgStock: FGStockItem[];
}

type SortField = 'productName' | 'internalSKU' | 'closingStock';
type SortDir = 'asc' | 'desc';

export function StockTab({ fgStock }: StockTabProps) {
    const [search, setSearch] = useState('');
    const [sortField, setSortField] = useState<SortField>('productName');
    const [sortDir, setSortDir] = useState<SortDir>('asc');

    const toggleSort = (field: SortField) => {
        if (sortField === field) {
            setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortField(field);
            setSortDir('asc');
        }
    };

    const filtered = fgStock
        .filter(item => {
            if (!search) return true;
            const q = search.toLowerCase();
            return (
                item.productName.toLowerCase().includes(q) ||
                item.internalSKU.toLowerCase().includes(q)
            );
        })
        .sort((a, b) => {
            const dir = sortDir === 'asc' ? 1 : -1;
            if (sortField === 'closingStock') {
                return (a.closingStock - b.closingStock) * dir;
            }
            return a[sortField].localeCompare(b[sortField]) * dir;
        });

    const totalStock = filtered.reduce((s, i) => s + i.closingStock, 0);
    const lowStockCount = filtered.filter(i => i.closingStock <= 50).length;
    const outOfStockCount = filtered.filter(i => i.closingStock === 0).length;

    const SortIcon = ({ field }: { field: SortField }) => {
        if (sortField !== field) return <ArrowUpDown size={11} style={{ opacity: 0.4 }} />;
        return sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />;
    };

    return (
        <div>
            {/* Mini Stats */}
            <div style={{
                display: 'flex',
                gap: 12,
                marginBottom: 16,
                flexWrap: 'wrap',
            }}>
                <div style={miniStatStyle}>
                    <span style={{ fontSize: 18, fontWeight: 700 }}>{filtered.length}</span>
                    <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>SKUs</span>
                </div>
                <div style={miniStatStyle}>
                    <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-primary)' }}>
                        {totalStock.toLocaleString()}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Total Stock</span>
                </div>
                <div style={miniStatStyle}>
                    <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-warning)' }}>
                        {lowStockCount}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Low Stock (≤50)</span>
                </div>
                <div style={miniStatStyle}>
                    <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-danger)' }}>
                        {outOfStockCount}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Out of Stock</span>
                </div>
            </div>

            {/* Search */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '0 12px',
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                marginBottom: 14,
                maxWidth: 360,
            }}>
                <Search size={14} color="var(--color-text-muted)" />
                <input
                    type="text"
                    placeholder="Search SKU or product..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{
                        border: 'none',
                        outline: 'none',
                        width: '100%',
                        padding: '9px 0',
                        fontSize: 13,
                        background: 'transparent',
                        color: 'var(--color-text-primary)',
                    }}
                />
            </div>

            {/* Stock Table */}
            <div style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
            }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                        <tr style={{
                            background: 'var(--color-surface-alt)',
                            borderBottom: '1px solid var(--color-border)',
                        }}>
                            <th style={thStyle}>#</th>
                            <th
                                style={{ ...thStyle, textAlign: 'left', cursor: 'pointer', userSelect: 'none' }}
                                onClick={() => toggleSort('internalSKU')}
                            >
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    SKU <SortIcon field="internalSKU" />
                                </span>
                            </th>
                            <th
                                style={{ ...thStyle, textAlign: 'left', cursor: 'pointer', userSelect: 'none' }}
                                onClick={() => toggleSort('productName')}
                            >
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    Product <SortIcon field="productName" />
                                </span>
                            </th>
                            <th style={thStyle}>Weight</th>
                            <th
                                style={{ ...thStyle, cursor: 'pointer', userSelect: 'none' }}
                                onClick={() => toggleSort('closingStock')}
                            >
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                                    Live Stock <SortIcon field="closingStock" />
                                </span>
                            </th>
                            <th style={thStyle}>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.map((item, idx) => {
                            const isOut = item.closingStock === 0;
                            const isLow = item.closingStock > 0 && item.closingStock <= 50;

                            return (
                                <tr
                                    key={item.internalSKU + idx}
                                    className="animate-fade-in"
                                    style={{
                                        borderBottom: '1px solid var(--color-border-light)',
                                        animationDelay: `${Math.min(idx * 15, 500)}ms`,
                                        animationFillMode: 'both',
                                        transition: 'background 0.15s',
                                    }}
                                    onMouseEnter={e =>
                                        ((e.currentTarget as HTMLTableRowElement).style.background = 'var(--color-surface-hover)')
                                    }
                                    onMouseLeave={e =>
                                        ((e.currentTarget as HTMLTableRowElement).style.background = 'transparent')
                                    }
                                >
                                    <td style={{ ...tdStyle, color: 'var(--color-text-muted)', fontWeight: 500, width: 40 }}>
                                        {idx + 1}
                                    </td>
                                    <td style={{ ...tdStyle, textAlign: 'left' }}>
                                        <span style={{
                                            padding: '2px 8px',
                                            borderRadius: 4,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            background: 'var(--color-surface-alt)',
                                            color: 'var(--color-text-primary)',
                                            fontFamily: 'monospace',
                                        }}>
                                            {item.internalSKU}
                                        </span>
                                    </td>
                                    <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 500 }}>
                                        {item.productName}
                                    </td>
                                    <td style={{ ...tdStyle, color: 'var(--color-text-muted)' }}>
                                        {item.weight || '—'}
                                    </td>
                                    <td style={{
                                        ...tdStyle,
                                        fontWeight: 700,
                                        fontSize: 14,
                                        color: isOut
                                            ? 'var(--color-danger)'
                                            : isLow
                                                ? 'var(--color-warning)'
                                                : 'var(--color-text-primary)',
                                    }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                                            {(isOut || isLow) && <AlertTriangle size={12} />}
                                            {item.closingStock.toLocaleString()}
                                        </span>
                                    </td>
                                    <td style={tdStyle}>
                                        <span style={{
                                            padding: '3px 10px',
                                            borderRadius: 20,
                                            fontSize: 10,
                                            fontWeight: 600,
                                            background: isOut
                                                ? 'var(--color-danger-bg)'
                                                : isLow
                                                    ? 'var(--color-warning-bg)'
                                                    : 'var(--color-success-bg)',
                                            color: isOut
                                                ? 'var(--color-danger)'
                                                : isLow
                                                    ? 'var(--color-warning)'
                                                    : 'var(--color-success)',
                                        }}>
                                            {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                {filtered.length === 0 && (
                    <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)', fontSize: 14 }}>
                        No SKUs found.
                    </div>
                )}
            </div>
        </div>
    );
}

const thStyle: React.CSSProperties = {
    padding: '10px 12px',
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: 'var(--color-text-muted)',
    textAlign: 'center',
    whiteSpace: 'nowrap',
};

const tdStyle: React.CSSProperties = {
    padding: '10px 12px',
    textAlign: 'center',
    verticalAlign: 'middle',
};

const miniStatStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
    padding: '12px 20px',
    background: 'var(--color-surface)',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-md)',
    minWidth: 100,
};
