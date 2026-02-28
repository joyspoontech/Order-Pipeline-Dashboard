'use client';

import { useState, useEffect, useRef } from 'react';
import type { POGroup, FGStockItem, POLineItem } from '@/types';
import {
    X,
    MapPin,
    Calendar,
    Hash,
    AlertTriangle,
    Package,
    Truck,
    MessageSquare,
    ClipboardEdit,
    Save,
    Loader2,
    CheckCircle,
} from 'lucide-react';

interface PODetailModalProps {
    po: POGroup;
    fgStock: FGStockItem[];
    onClose: () => void;
    onRefresh: () => void;
}

interface LocalReadyState {
    [rowIndex: number]: number;
}

export function PODetailModal({ po, fgStock, onClose, onRefresh }: PODetailModalProps) {
    const [localReady, setLocalReady] = useState<LocalReadyState>({});
    const [localRemarks, setLocalRemarks] = useState<{ [key: number]: string }>({});
    const [localStatus, setLocalStatus] = useState<{ [key: number]: string }>({});
    const [saving, setSaving] = useState(false);
    const [dispatching, setDispatching] = useState(false);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);
    const overlayRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleEsc);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', handleEsc);
            document.body.style.overflow = '';
        };
    }, [onClose]);

    const getStockForSKU = (sku: string): number | null => {
        if (!sku || sku === 'SKU NOT FOUND') return null;
        const fg = fgStock.find(s => s.internalSKU === sku);
        return fg ? fg.closingStock : null;
    };

    // Apply "Ready" deduction logic: track cumulative usage per SKU
    const skuUsage = new Map<string, number>();
    po.items.forEach(item => {
        if (item.internalSKU && item.internalSKU !== 'SKU NOT FOUND') {
            const ready = localReady[item.rowIndex] ?? item.ready;
            const current = skuUsage.get(item.internalSKU) || 0;
            skuUsage.set(item.internalSKU, current + ready);
        }
    });

    const getEffectiveStock = (item: POLineItem): number | null => {
        const stock = getStockForSKU(item.internalSKU);
        if (stock === null) return null;
        const totalUsed = skuUsage.get(item.internalSKU) || 0;
        const thisReady = localReady[item.rowIndex] ?? item.ready;
        return stock - totalUsed + thisReady; // available for THIS item
    };

    const handleReadyChange = (rowIndex: number, value: string) => {
        const num = parseInt(value) || 0;
        setLocalReady(prev => ({ ...prev, [rowIndex]: num }));
    };

    const hasChanges = Object.keys(localReady).length > 0 ||
        Object.keys(localRemarks).length > 0 ||
        Object.keys(localStatus).length > 0;

    const handleSave = async () => {
        if (!hasChanges) return;
        setSaving(true);
        setSaveMessage(null);

        const updates: { rowIndex: number; field: string; value: string | number }[] = [];

        for (const [rowIdx, val] of Object.entries(localReady)) {
            updates.push({ rowIndex: Number(rowIdx), field: 'ready', value: val });
        }
        for (const [rowIdx, val] of Object.entries(localRemarks)) {
            updates.push({ rowIndex: Number(rowIdx), field: 'remarks', value: val });
        }
        for (const [rowIdx, val] of Object.entries(localStatus)) {
            updates.push({ rowIndex: Number(rowIdx), field: 'status', value: val });
        }

        try {
            const res = await fetch('/api/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'updateCells', updates }),
            });
            const data = await res.json();

            if (res.ok && data.success) {
                setSaveMessage('Saved to Google Sheet!');
                setTimeout(() => {
                    onRefresh();
                    setSaveMessage(null);
                }, 1500);
            } else {
                setSaveMessage(data.error || 'Failed to save');
            }
        } catch {
            setSaveMessage('Network error — check Apps Script URL');
        } finally {
            setSaving(false);
        }
    };

    const handleDispatch = async () => {
        if (!confirm('Mark this PO as Dispatched? All items will be moved to the Backup Data sheet.')) return;
        setDispatching(true);

        try {
            const rowIndices = po.items.map(i => i.rowIndex);
            const res = await fetch('/api/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'dispatch', rowIndices }),
            });
            const data = await res.json();

            if (res.ok && data.success) {
                setSaveMessage('Dispatched!');
                setTimeout(() => {
                    onRefresh();
                    onClose();
                }, 1000);
            } else {
                setSaveMessage(data.error || 'Failed to dispatch');
            }
        } catch {
            setSaveMessage('Network error');
        } finally {
            setDispatching(false);
        }
    };

    return (
        <div
            ref={overlayRef}
            onClick={e => {
                if (e.target === overlayRef.current) onClose();
            }}
            className="animate-fade-in"
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: 'rgba(15, 23, 42, 0.5)',
                backdropFilter: 'blur(4px)',
                zIndex: 1000,
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                padding: '40px 20px',
                overflowY: 'auto',
            }}
        >
            <div
                className="animate-slide-up"
                style={{
                    background: 'var(--color-surface)',
                    borderRadius: 'var(--radius-xl)',
                    boxShadow: 'var(--shadow-xl)',
                    width: '100%',
                    maxWidth: 1100,
                    maxHeight: 'calc(100vh - 80px)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                }}
            >
                {/* Modal Header */}
                <div style={{
                    padding: '20px 24px',
                    borderBottom: '1px solid var(--color-border)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    flexShrink: 0,
                }}>
                    <div>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            marginBottom: 6,
                        }}>
                            <div style={{
                                width: 32,
                                height: 32,
                                borderRadius: 'var(--radius-sm)',
                                background: 'var(--color-info-bg)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}>
                                <Package size={16} color="var(--color-primary)" />
                            </div>
                            <h2 style={{ fontSize: 18, fontWeight: 700 }}>
                                {po.channel || 'Unknown Vendor'}
                            </h2>
                        </div>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 16,
                            fontSize: 13,
                            color: 'var(--color-text-muted)',
                        }}>
                            {po.poNumber !== '-' && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <Hash size={12} /> {po.poNumber}
                                </span>
                            )}
                            {po.location && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <MapPin size={12} /> {po.location}
                                </span>
                            )}
                            {po.date && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <Calendar size={12} /> {po.date}
                                </span>
                            )}
                            {po.dispatchDate && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <Truck size={12} /> Dispatch: {po.dispatchDate}
                                </span>
                            )}
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        style={{
                            width: 32,
                            height: 32,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            border: 'none',
                            background: 'var(--color-surface-alt)',
                            borderRadius: 'var(--radius-sm)',
                            cursor: 'pointer',
                            color: 'var(--color-text-muted)',
                            transition: 'all 0.15s',
                            flexShrink: 0,
                        }}
                        onMouseEnter={e => {
                            (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-danger-bg)';
                            (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-danger)';
                        }}
                        onMouseLeave={e => {
                            (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-surface-alt)';
                            (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-muted)';
                        }}
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Items Table */}
                <div style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '0',
                }}>
                    <table style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: 13,
                    }}>
                        <thead>
                            <tr style={{
                                position: 'sticky',
                                top: 0,
                                background: 'var(--color-surface-alt)',
                                zIndex: 10,
                                borderBottom: '1px solid var(--color-border)',
                            }}>
                                <th style={thStyle}>#</th>
                                <th style={{ ...thStyle, textAlign: 'left', minWidth: 200 }}>Product</th>
                                <th style={thStyle}>SKU</th>
                                <th style={thStyle}>PO Qty</th>
                                <th style={{ ...thStyle, minWidth: 90 }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                                        Live Stock
                                    </span>
                                </th>
                                <th style={{ ...thStyle, minWidth: 80 }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                                        <ClipboardEdit size={12} />
                                        Ready
                                    </span>
                                </th>
                                <th style={thStyle}>Balance</th>
                                <th style={{ ...thStyle, minWidth: 140 }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                                        <MessageSquare size={12} />
                                        Remarks
                                    </span>
                                </th>
                                <th style={thStyle}>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {po.items.map((item, idx) => {
                                const effectiveStock = getEffectiveStock(item);
                                const readyVal = localReady[item.rowIndex] ?? item.ready;
                                const isOverStock = effectiveStock !== null && readyVal > effectiveStock;
                                const stockIsLow = effectiveStock !== null && effectiveStock < 0;
                                const balance = item.poQuantity - readyVal;

                                return (
                                    <tr
                                        key={`${item.rowIndex}-${idx}`}
                                        style={{
                                            borderBottom: '1px solid var(--color-border-light)',
                                            transition: 'background 0.15s',
                                        }}
                                        onMouseEnter={e =>
                                            ((e.currentTarget as HTMLTableRowElement).style.background = 'var(--color-surface-hover)')
                                        }
                                        onMouseLeave={e =>
                                            ((e.currentTarget as HTMLTableRowElement).style.background = 'transparent')
                                        }
                                    >
                                        <td style={{ ...tdStyle, color: 'var(--color-text-muted)', fontWeight: 500 }}>
                                            {idx + 1}
                                        </td>
                                        <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 500 }}>
                                            <div>{item.product}</div>
                                            {item.weight && (
                                                <div style={{
                                                    fontSize: 11,
                                                    color: 'var(--color-text-muted)',
                                                    marginTop: 2,
                                                }}>
                                                    {item.weight}
                                                </div>
                                            )}
                                        </td>
                                        <td style={tdStyle}>
                                            <span style={{
                                                padding: '2px 8px',
                                                borderRadius: 4,
                                                fontSize: 11,
                                                fontWeight: 600,
                                                background: item.internalSKU === 'SKU NOT FOUND'
                                                    ? 'var(--color-warning-bg)'
                                                    : 'var(--color-surface-alt)',
                                                color: item.internalSKU === 'SKU NOT FOUND'
                                                    ? 'var(--color-warning)'
                                                    : 'var(--color-text-secondary)',
                                            }}>
                                                {item.internalSKU || '-'}
                                            </span>
                                        </td>
                                        <td style={{ ...tdStyle, fontWeight: 600 }}>
                                            {item.poQuantity.toLocaleString()}
                                        </td>

                                        {/* Live Stock Column */}
                                        <td style={tdStyle}>
                                            {effectiveStock !== null ? (
                                                <span style={{
                                                    fontWeight: 600,
                                                    color: stockIsLow ? 'var(--color-danger)' : 'var(--color-success)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 4,
                                                    justifyContent: 'center',
                                                }}>
                                                    {stockIsLow && <AlertTriangle size={12} />}
                                                    {effectiveStock.toLocaleString()}
                                                </span>
                                            ) : (
                                                <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                                            )}
                                        </td>

                                        {/* Ready Input */}
                                        <td style={tdStyle}>
                                            <div style={{ position: 'relative' }}>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={readyVal || ''}
                                                    placeholder="0"
                                                    onChange={e => handleReadyChange(item.rowIndex, e.target.value)}
                                                    style={{
                                                        width: 70,
                                                        padding: '6px 8px',
                                                        border: `2px solid ${isOverStock ? 'var(--color-danger)' : 'var(--color-border)'}`,
                                                        borderRadius: 'var(--radius-sm)',
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        textAlign: 'center',
                                                        outline: 'none',
                                                        background: isOverStock ? 'var(--color-danger-bg)' : 'var(--color-surface)',
                                                        color: isOverStock ? 'var(--color-danger)' : 'var(--color-text-primary)',
                                                        transition: 'all 0.15s',
                                                    }}
                                                    onFocus={e => {
                                                        if (!isOverStock) {
                                                            e.currentTarget.style.borderColor = 'var(--color-primary)';
                                                        }
                                                    }}
                                                    onBlur={e => {
                                                        if (!isOverStock) {
                                                            e.currentTarget.style.borderColor = 'var(--color-border)';
                                                        }
                                                    }}
                                                />
                                                {isOverStock && (
                                                    <div style={{
                                                        position: 'absolute',
                                                        top: '100%',
                                                        left: '50%',
                                                        transform: 'translateX(-50%)',
                                                        marginTop: 4,
                                                        padding: '3px 8px',
                                                        background: 'var(--color-danger)',
                                                        color: '#fff',
                                                        borderRadius: 4,
                                                        fontSize: 10,
                                                        fontWeight: 600,
                                                        whiteSpace: 'nowrap',
                                                        zIndex: 20,
                                                    }}>
                                                        <AlertTriangle size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                                                        Exceeds stock!
                                                    </div>
                                                )}
                                            </div>
                                        </td>

                                        {/* Balance */}
                                        <td style={{
                                            ...tdStyle,
                                            fontWeight: 600,
                                            color: balance > 0 ? 'var(--color-warning)' : 'var(--color-success)',
                                        }}>
                                            {balance.toLocaleString()}
                                        </td>

                                        {/* Remarks */}
                                        <td style={tdStyle}>
                                            <input
                                                type="text"
                                                value={localRemarks[item.rowIndex] ?? item.finalRemarks}
                                                placeholder="Add remarks..."
                                                onChange={e => setLocalRemarks(prev => ({
                                                    ...prev,
                                                    [item.rowIndex]: e.target.value,
                                                }))}
                                                style={{
                                                    width: '100%',
                                                    minWidth: 120,
                                                    padding: '5px 8px',
                                                    border: '1px solid var(--color-border-light)',
                                                    borderRadius: 'var(--radius-sm)',
                                                    fontSize: 12,
                                                    outline: 'none',
                                                    background: 'transparent',
                                                    color: 'var(--color-text-secondary)',
                                                    transition: 'border-color 0.15s',
                                                }}
                                                onFocus={e => {
                                                    e.currentTarget.style.borderColor = 'var(--color-primary)';
                                                }}
                                                onBlur={e => {
                                                    e.currentTarget.style.borderColor = 'var(--color-border-light)';
                                                }}
                                            />
                                        </td>

                                        {/* Status */}
                                        <td style={tdStyle}>
                                            <select
                                                value={localStatus[item.rowIndex] ?? item.status}
                                                onChange={e => setLocalStatus(prev => ({
                                                    ...prev,
                                                    [item.rowIndex]: e.target.value,
                                                }))}
                                                style={{
                                                    padding: '4px 6px',
                                                    border: '1px solid var(--color-border-light)',
                                                    borderRadius: 'var(--radius-sm)',
                                                    fontSize: 11,
                                                    fontWeight: 500,
                                                    outline: 'none',
                                                    cursor: 'pointer',
                                                    background: 'transparent',
                                                    color: 'var(--color-text-secondary)',
                                                }}
                                            >
                                                <option value="">—</option>
                                                <option value="Dispatched">Dispatched</option>
                                            </select>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Modal Footer */}
                <div style={{
                    padding: '16px 24px',
                    borderTop: '1px solid var(--color-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'var(--color-surface-alt)',
                    flexShrink: 0,
                }}>
                    <div style={{
                        fontSize: 12,
                        color: 'var(--color-text-muted)',
                    }}>
                        {po.items.length} items &bull; Total Qty: {po.totalQuantity.toLocaleString()}
                        {po.poExpiryDate && (
                            <span> &bull; Expiry: {po.poExpiryDate}</span>
                        )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {saveMessage && (
                            <span style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 12,
                                fontWeight: 500,
                                color: saveMessage.includes('Saved') || saveMessage.includes('Dispatched')
                                    ? 'var(--color-success)'
                                    : 'var(--color-danger)',
                            }}>
                                {saveMessage.includes('Saved') || saveMessage.includes('Dispatched')
                                    ? <CheckCircle size={14} />
                                    : <AlertTriangle size={14} />}
                                {saveMessage}
                            </span>
                        )}
                        <button
                            onClick={onClose}
                            style={{
                                padding: '8px 16px',
                                background: 'var(--color-surface)',
                                border: '1px solid var(--color-border)',
                                borderRadius: 'var(--radius-sm)',
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 500,
                                color: 'var(--color-text-secondary)',
                                transition: 'all 0.15s',
                            }}
                        >
                            Close
                        </button>
                        <button
                            onClick={handleDispatch}
                            disabled={dispatching}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '8px 16px',
                                background: 'var(--color-surface)',
                                border: '1px solid var(--color-warning)',
                                borderRadius: 'var(--radius-sm)',
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 600,
                                color: 'var(--color-warning)',
                                transition: 'all 0.15s',
                                opacity: dispatching ? 0.6 : 1,
                            }}
                        >
                            {dispatching
                                ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                                : <Truck size={14} />}
                            Dispatch
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={saving || !hasChanges}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '8px 18px',
                                background: hasChanges
                                    ? 'var(--color-primary)'
                                    : 'var(--color-border)',
                                border: 'none',
                                borderRadius: 'var(--radius-sm)',
                                cursor: hasChanges ? 'pointer' : 'default',
                                fontSize: 13,
                                fontWeight: 600,
                                color: '#fff',
                                transition: 'all 0.15s',
                                opacity: saving ? 0.7 : 1,
                            }}
                        >
                            {saving
                                ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                                : <Save size={14} />}
                            {saving ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </div>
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
