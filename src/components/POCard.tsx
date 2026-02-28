'use client';

import type { POGroup } from '@/types';
import {
    MapPin,
    Calendar,
    Hash,
    ChevronRight,
    AlertCircle,
} from 'lucide-react';

interface POCardProps {
    po: POGroup;
    onClick: () => void;
    index: number;
}

const statusConfig = {
    pending: {
        label: 'Pending',
        color: 'var(--color-warning)',
        bg: 'var(--color-warning-bg)',
    },
    partial: {
        label: 'In Progress',
        color: 'var(--color-info)',
        bg: 'var(--color-info-bg)',
    },
    complete: {
        label: 'Ready',
        color: 'var(--color-success)',
        bg: 'var(--color-success-bg)',
    },
    dispatched: {
        label: 'Dispatched',
        color: 'var(--color-text-muted)',
        bg: 'var(--color-surface-alt)',
    },
};

export function POCard({ po, onClick, index }: POCardProps) {
    const cfg = statusConfig[po.status];
    const progressPercent =
        po.totalQuantity > 0
            ? Math.min(100, Math.round((po.totalReady / po.totalQuantity) * 100))
            : 0;

    const hasExpiry = po.poExpiryDate && po.poExpiryDate.trim();
    const isExpiringSoon = hasExpiry && isDateWithinDays(po.poExpiryDate, 3);

    return (
        <div
            className="animate-fade-in"
            onClick={onClick}
            style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-lg)',
                padding: '18px 20px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                animationDelay: `${index * 40}ms`,
                animationFillMode: 'both',
                position: 'relative',
                overflow: 'hidden',
            }}
            onMouseEnter={e => {
                (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--color-primary-light)';
                (e.currentTarget as HTMLDivElement).style.boxShadow = 'var(--shadow-md)';
                (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={e => {
                (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--color-border)';
                (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
                (e.currentTarget as HTMLDivElement).style.transform = 'none';
            }}
        >
            {/* Top row */}
            <div style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                marginBottom: 12,
            }}>
                <div>
                    <div style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: 'var(--color-text-primary)',
                        marginBottom: 4,
                    }}>
                        {po.channel || 'Unknown Vendor'}
                    </div>
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        fontSize: 12,
                        color: 'var(--color-text-muted)',
                    }}>
                        {po.poNumber !== '-' && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Hash size={11} />
                                {po.poNumber}
                            </span>
                        )}
                        {po.location && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <MapPin size={11} />
                                {po.location}
                            </span>
                        )}
                    </div>
                </div>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                }}>
                    {isExpiringSoon && (
                        <AlertCircle size={14} color="var(--color-danger)" />
                    )}
                    <span style={{
                        padding: '4px 10px',
                        borderRadius: 20,
                        fontSize: 11,
                        fontWeight: 600,
                        color: cfg.color,
                        background: cfg.bg,
                    }}>
                        {cfg.label}
                    </span>
                </div>
            </div>

            {/* Date & Items */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                fontSize: 12,
                color: 'var(--color-text-secondary)',
                marginBottom: 14,
            }}>
                {po.date && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={12} />
                        {po.date}
                    </span>
                )}
                <span>{po.items.length} items</span>
                <span>{po.totalQuantity.toLocaleString()} qty</span>
            </div>

            {/* Progress Bar */}
            <div style={{ marginBottom: 10 }}>
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 11,
                    color: 'var(--color-text-muted)',
                    marginBottom: 6,
                    fontWeight: 500,
                }}>
                    <span>Ready progress</span>
                    <span>{progressPercent}%</span>
                </div>
                <div style={{
                    height: 5,
                    background: 'var(--color-border-light)',
                    borderRadius: 10,
                    overflow: 'hidden',
                }}>
                    <div style={{
                        height: '100%',
                        width: `${progressPercent}%`,
                        background: progressPercent === 100
                            ? 'var(--color-success)'
                            : 'var(--color-primary)',
                        borderRadius: 10,
                        transition: 'width 0.6s cubic-bezier(0.16, 1, 0.3, 1)',
                    }} />
                </div>
            </div>

            {/* Footer */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12,
            }}>
                <span style={{ color: 'var(--color-text-muted)', fontWeight: 500 }}>
                    {po.totalReady.toLocaleString()} / {po.totalQuantity.toLocaleString()} ready
                </span>
                <span style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    color: 'var(--color-primary)',
                    fontWeight: 600,
                    fontSize: 12,
                }}>
                    View Details
                    <ChevronRight size={14} />
                </span>
            </div>
        </div>
    );
}

function isDateWithinDays(dateStr: string, days: number): boolean {
    try {
        const parts = dateStr.split('/');
        if (parts.length !== 3) return false;
        const d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
        const now = new Date();
        const diff = (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
        return diff >= 0 && diff <= days;
    } catch {
        return false;
    }
}
