'use client';

import type { DashboardData } from '@/types';
import { Package, TrendingUp, AlertTriangle, CheckCircle, Warehouse } from 'lucide-react';

interface StatsBarProps {
    data: DashboardData | null;
}

export function StatsBar({ data }: StatsBarProps) {
    if (!data) return null;

    const totalActive = data.activePOs.length;
    const totalItems = data.activePOs.reduce((s, po) => s + po.items.length, 0);
    const totalQty = data.activePOs.reduce((s, po) => s + po.totalQuantity, 0);
    const pendingCount = data.activePOs.filter(po => po.status === 'pending').length;
    const partialCount = data.activePOs.filter(po => po.status === 'partial').length;
    const completeCount = data.activePOs.filter(po => po.status === 'complete').length;
    const totalAvailableStock = data.fgStock.reduce((s, item) => s + item.closingStock, 0);

    const stats = [
        {
            label: 'Active POs',
            value: totalActive,
            icon: Package,
            color: 'var(--color-primary)',
            bg: 'var(--color-info-bg)',
        },
        {
            label: 'Total Qty',
            value: totalQty.toLocaleString(),
            icon: TrendingUp,
            color: 'var(--color-text-secondary)',
            bg: 'var(--color-surface)',
        },
        {
            label: 'Available Stock',
            value: totalAvailableStock.toLocaleString(),
            icon: Warehouse,
            color: 'var(--color-primary)',
            bg: 'var(--color-info-bg)',
        },
        {
            label: 'Pending',
            value: pendingCount,
            icon: AlertTriangle,
            color: 'var(--color-warning)',
            bg: 'var(--color-warning-bg)',
        },
        {
            label: 'Ready',
            value: completeCount,
            icon: CheckCircle,
            color: 'var(--color-success)',
            bg: 'var(--color-success-bg)',
        },
    ];

    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
        }}>
            {stats.map((stat, i) => (
                <div
                    key={stat.label}
                    className="animate-fade-in"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '16px 18px',
                        background: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        animationDelay: `${i * 60}ms`,
                        animationFillMode: 'both',
                    }}
                >
                    <div style={{
                        width: 36,
                        height: 36,
                        borderRadius: 'var(--radius-sm)',
                        background: stat.bg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                    }}>
                        <stat.icon size={18} color={stat.color} />
                    </div>
                    <div>
                        <div style={{
                            fontSize: 20,
                            fontWeight: 700,
                            color: 'var(--color-text-primary)',
                            lineHeight: 1.2,
                        }}>
                            {stat.value}
                        </div>
                        <div style={{
                            fontSize: 12,
                            color: 'var(--color-text-muted)',
                            fontWeight: 500,
                        }}>
                            {stat.label}
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}
