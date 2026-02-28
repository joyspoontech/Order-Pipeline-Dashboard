'use client';

import { useState, useEffect, useCallback } from 'react';
import type { DashboardData, POGroup } from '@/types';
import { POCard } from '@/components/POCard';
import { PODetailModal } from '@/components/PODetailModal';
import { StatsBar } from '@/components/StatsBar';
import { StockTab } from '@/components/StockTab';
import { SalesTab } from '@/components/SalesTab';
import {
  Package,
  RefreshCw,
  Search,
  Filter,
  Truck,
  Clock,
  Warehouse,
  TrendingUp,
} from 'lucide-react';

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'active' | 'dispatched' | 'stock' | 'sales'>('active');
  const [selectedPO, setSelectedPO] = useState<POGroup | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterChannel, setFilterChannel] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await fetch('/api/dashboard');
      if (!res.ok) throw new Error('Failed to fetch data');
      const json = await res.json();
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 120000); // refresh every 2 min
    return () => clearInterval(interval);
  }, [fetchData]);

  const poList = activeTab === 'active' ? data?.activePOs : data?.dispatchedPOs;

  const channels = [...new Set(poList?.map(po => po.channel).filter(Boolean) || [])];

  const filteredPOs = poList?.filter(po => {
    const matchesSearch =
      !searchQuery ||
      po.channel.toLowerCase().includes(searchQuery.toLowerCase()) ||
      po.poNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      po.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      po.items.some(i => i.product.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesChannel = !filterChannel || po.channel === filterChannel;
    return matchesSearch && matchesChannel;
  }) || [];

  if (loading) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        gap: '12px',
        color: 'var(--color-text-secondary)',
      }}>
        <RefreshCw size={20} style={{ animation: 'spin 1s linear infinite' }} />
        <span style={{ fontSize: '15px', fontWeight: 500 }}>Loading dashboard...</span>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        gap: '16px',
      }}>
        <div style={{
          padding: '16px 24px',
          background: 'var(--color-danger-bg)',
          color: 'var(--color-danger)',
          borderRadius: 'var(--radius-md)',
          fontSize: '14px',
          fontWeight: 500,
        }}>
          {error}
        </div>
        <button onClick={fetchData} style={{
          padding: '10px 20px',
          background: 'var(--color-primary)',
          color: '#fff',
          border: 'none',
          borderRadius: 'var(--radius-sm)',
          cursor: 'pointer',
          fontSize: '14px',
          fontWeight: 500,
        }}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', padding: '24px 20px' }}>
      {/* Header */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 24,
        flexWrap: 'wrap',
        gap: 12,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 40,
            height: 40,
            borderRadius: 'var(--radius-md)',
            background: 'linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <Package size={20} color="#fff" />
          </div>
          <div>
            <h1 style={{
              fontSize: 22,
              fontWeight: 700,
              color: 'var(--color-text-primary)',
              lineHeight: 1.2,
            }}>
              PO Dispatch Dashboard
            </h1>
            <p style={{
              fontSize: 13,
              color: 'var(--color-text-muted)',
              marginTop: 2,
            }}>
              Joyspoon Warehouse Operations
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {data?.lastUpdated && (
            <span style={{
              fontSize: 12,
              color: 'var(--color-text-muted)',
              marginRight: 8,
            }}>
              Updated {new Date(data.lastUpdated).toLocaleTimeString('en-IN')}
            </span>
          )}
          <button
            onClick={fetchData}
            disabled={refreshing}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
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
            <RefreshCw
              size={14}
              style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined}
            />
            Refresh
          </button>
        </div>
      </header>

      {/* Stats Bar */}
      <StatsBar data={data} />

      {/* Tabs & Filters */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
        marginTop: 24,
        flexWrap: 'wrap',
        gap: 12,
      }}>
        {/* Tabs */}
        <div style={{
          display: 'flex',
          background: 'var(--color-surface)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
          overflow: 'hidden',
        }}>
          <button
            onClick={() => setActiveTab('active')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '10px 18px',
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              background: activeTab === 'active' ? 'var(--color-primary)' : 'transparent',
              color: activeTab === 'active' ? '#fff' : 'var(--color-text-secondary)',
              transition: 'all 0.2s',
            }}
          >
            <Clock size={14} />
            Active POs
            <span style={{
              background: activeTab === 'active' ? 'rgba(255,255,255,0.25)' : 'var(--color-border)',
              padding: '2px 8px',
              borderRadius: 20,
              fontSize: 11,
              fontWeight: 700,
            }}>
              {data?.activePOs.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('dispatched')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '10px 18px',
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              background: activeTab === 'dispatched' ? 'var(--color-primary)' : 'transparent',
              color: activeTab === 'dispatched' ? '#fff' : 'var(--color-text-secondary)',
              transition: 'all 0.2s',
            }}
          >
            <Truck size={14} />
            Dispatched
            <span style={{
              background: activeTab === 'dispatched' ? 'rgba(255,255,255,0.25)' : 'var(--color-border)',
              padding: '2px 8px',
              borderRadius: 20,
              fontSize: 11,
              fontWeight: 700,
            }}>
              {data?.dispatchedPOs.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('stock')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '10px 18px',
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              background: activeTab === 'stock' ? 'var(--color-primary)' : 'transparent',
              color: activeTab === 'stock' ? '#fff' : 'var(--color-text-secondary)',
              transition: 'all 0.2s',
            }}
          >
            <Warehouse size={14} />
            Live Stock
            <span style={{
              background: activeTab === 'stock' ? 'rgba(255,255,255,0.25)' : 'var(--color-border)',
              padding: '2px 8px',
              borderRadius: 20,
              fontSize: 11,
              fontWeight: 700,
            }}>
              {data?.fgStock.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('sales')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '10px 18px',
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              background: activeTab === 'sales' ? 'var(--color-primary)' : 'transparent',
              color: activeTab === 'sales' ? '#fff' : 'var(--color-text-secondary)',
              transition: 'all 0.2s',
            }}
          >
            <TrendingUp size={14} />
            Sales
          </button>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '0 12px',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            minWidth: 220,
          }}>
            <Search size={14} color="var(--color-text-muted)" />
            <input
              type="text"
              placeholder="Search POs, vendors, products..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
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
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '0 12px',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
          }}>
            <Filter size={14} color="var(--color-text-muted)" />
            <select
              value={filterChannel}
              onChange={e => setFilterChannel(e.target.value)}
              style={{
                border: 'none',
                outline: 'none',
                padding: '9px 0',
                fontSize: 13,
                background: 'transparent',
                color: 'var(--color-text-primary)',
                cursor: 'pointer',
              }}
            >
              <option value="">All Channels</option>
              {channels.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Content Area */}
      {activeTab === 'sales' ? (
        <SalesTab />
      ) : activeTab === 'stock' ? (
        <StockTab fgStock={data?.fgStock || []} />
      ) : (
        <>
          {filteredPOs.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: 60,
              color: 'var(--color-text-muted)',
              fontSize: 14,
            }}>
              No purchase orders found.
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
              gap: 14,
            }}>
              {filteredPOs.map((po, idx) => (
                <POCard
                  key={po.id}
                  po={po}
                  onClick={() => setSelectedPO(po)}
                  index={idx}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Detail Modal */}
      {selectedPO && (
        <PODetailModal
          po={selectedPO}
          fgStock={data?.fgStock || []}
          onClose={() => setSelectedPO(null)}
          onRefresh={fetchData}
        />
      )}
    </div>
  );
}
