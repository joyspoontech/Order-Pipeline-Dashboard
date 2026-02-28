import { NextResponse } from 'next/server';
import { fetchViaAppsScript, FG_SHEET_NAME } from '@/lib/sheets';

const SALES_URL = process.env.SALES_APPS_SCRIPT_URL || '';

async function callSalesScript(body: Record<string, unknown>) {
    if (!SALES_URL) throw new Error('SALES_APPS_SCRIPT_URL not configured');
    const res = await fetch(SALES_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Sales script returned ${res.status}`);
    return res.json();
}

// ─── Q-Commerce Channel Detection ────────────────────────────────────
const QCOM_RULES: { channel: string; matchers: string[] }[] = [
    { channel: 'Swiggy', matchers: ['cloudstore retail private limited', 'cloudkart ventures private limited', 'moksh enterprises private limited'] },
    { channel: 'BigBasket', matchers: ['innovative retail concepts'] },
    { channel: 'Smytten', matchers: ['octavos enterprise solutions'] },
    { channel: 'Zepto', matchers: ['zepto private limited'] },
    { channel: 'Flipkart (Q-Com)', matchers: ['flipkart india'] },
];

function detectQComChannel(customerName: string): string | null {
    const lower = customerName.toLowerCase();
    for (const rule of QCOM_RULES) {
        for (const m of rule.matchers) { if (lower.includes(m)) return rule.channel; }
    }
    return null;
}

function parseDate(raw: string): string {
    const s = raw.trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const parts = s.split('/');
    if (parts.length === 3 && parts[2].length === 4) return `${parts[2]}-${parts[1]}-${parts[0]}`;
    return s.split(' ')[0] || '';
}

// ─── Parse FG stock from Apps Script 2D array ──────────────────────
interface FGStock { sku: string; name: string; closingStock: number }

function parseFGStock(rows: unknown[][]): FGStock[] {
    if (!rows || rows.length < 3) return [];
    const stocks: FGStock[] = [];
    let lastName = '';
    for (let i = 2; i < rows.length; i++) {
        const r = rows[i];
        const sku = String(r[0] || '').trim();
        if (!sku) continue;
        const rawName = String(r[1] || '').trim();
        if (rawName) lastName = rawName;
        let closingStock = 0;
        for (let j = r.length - 1; j >= 3; j--) {
            const val = parseFloat(String(r[j]));
            if (!isNaN(val)) { closingStock = val; break; }
        }
        stocks.push({ sku, name: rawName || lastName, closingStock });
    }
    return stocks;
}

// ─── Shared aggregation logic ──────────────────────────────────────
interface ParsedRow {
    qty: number; price: number; orderType: string; channel: string;
    sku: string; productName: string; dateKey: string; status: string;
    state: string; payment: string; customerName: string; qComChannel: string | null;
}

function parseRows(headers: string[], rows: unknown[][]): { parsed: ParsedRow[]; filterOptions: Record<string, Set<string>> } {
    const col = (name: string) => {
        const lower = name.toLowerCase();
        let idx = headers.findIndex(h => h.toLowerCase() === lower);
        if (idx === -1) idx = headers.findIndex(h => h.toLowerCase().includes(lower));
        return idx;
    };

    const iOrderType = col('Order Type'), iMPName = col('MP Name'), iSKU = col('SKU');
    const iProductName = col('Product Name'), iItemQty = col('Item Quantity');
    const iSellingPrice = col('Selling Price'), iOrderDate = col('Order Date');
    const iOrderStatus = col('Order Status'), iShippingState = col('Shipping State');
    const iPaymentMode = col('Payment Mode'), iShippingCustomer = col('Shipping Customer Name');

    const allChannels = new Set<string>(), allTypes = new Set<string>();
    const allStatuses = new Set<string>(), allStates = new Set<string>();
    const allPayments = new Set<string>(), allQCom = new Set<string>();

    const parsed: ParsedRow[] = [];
    rows.forEach(row => {
        const orderType = String(row[iOrderType] || '').trim();
        const channel = String(row[iMPName] || 'Unknown').trim();
        const status = String(row[iOrderStatus] || '').trim();
        const state = String(row[iShippingState] || '').trim();
        const payment = String(row[iPaymentMode] || '').trim();
        const customerName = iShippingCustomer >= 0 ? String(row[iShippingCustomer] || '').trim() : '';
        const qComChannel = detectQComChannel(customerName);

        if (channel) allChannels.add(channel);
        if (orderType) allTypes.add(orderType);
        if (status) allStatuses.add(status);
        if (state) allStates.add(state);
        if (payment) allPayments.add(payment);
        if (qComChannel) allQCom.add(qComChannel);

        parsed.push({
            qty: Number(row[iItemQty]) || 0, price: Number(row[iSellingPrice]) || 0,
            orderType, channel,
            sku: String(row[iSKU] || '').trim(), productName: String(row[iProductName] || '').trim(),
            dateKey: parseDate(String(row[iOrderDate] || '')), status, state, payment,
            customerName, qComChannel,
        });
    });

    return {
        parsed,
        filterOptions: { channels: allChannels, orderTypes: allTypes, statuses: allStatuses, states: allStates, payments: allPayments, qComChannels: allQCom },
    };
}

function aggregateRows(filtered: ParsedRow[]) {
    let totalOrders = 0, totalRevenue = 0, totalUnits = 0;
    let retailOrders = 0, retailRevenue = 0, bulkOrders = 0, bulkRevenue = 0;
    let prepaidCount = 0, codCount = 0;
    let cancelledOrders = 0, cancelledRevenue = 0;

    const channelMap: Record<string, { orders: number; revenue: number; units: number }> = {};
    const productMap: Record<string, { name: string; sku: string; units: number; revenue: number; orders: number }> = {};
    const stateMap: Record<string, { orders: number; revenue: number }> = {};
    const dailyMap: Record<string, { orders: number; revenue: number; units: number }> = {};
    const statusMap: Record<string, number> = {};
    const channelProductMap: Record<string, Record<string, { name: string; sku: string; units: number; revenue: number; orders: number }>> = {};
    const qComMap: Record<string, { orders: number; revenue: number; units: number }> = {};
    const qComProductMap: Record<string, Record<string, { name: string; sku: string; units: number; revenue: number; orders: number }>> = {};
    const cancelledByChannel: Record<string, { cancelled: number; total: number }> = {};
    const cancelledProductMap: Record<string, { name: string; sku: string; units: number; orders: number }> = {};

    filtered.forEach(r => {
        totalOrders++; totalRevenue += r.price; totalUnits += r.qty;

        // Track cancellations per channel
        if (!cancelledByChannel[r.channel]) cancelledByChannel[r.channel] = { cancelled: 0, total: 0 };
        cancelledByChannel[r.channel].total++;

        const isCancelled = r.status.toLowerCase().includes('cancel');
        if (isCancelled) {
            cancelledOrders++; cancelledRevenue += r.price;
            cancelledByChannel[r.channel].cancelled++;
            const pKey = r.sku || r.productName;
            if (pKey) {
                if (!cancelledProductMap[pKey]) cancelledProductMap[pKey] = { name: r.productName, sku: r.sku, units: 0, orders: 0 };
                cancelledProductMap[pKey].units += r.qty;
                cancelledProductMap[pKey].orders++;
            }
        }

        if (r.orderType === 'B2B') { bulkOrders++; bulkRevenue += r.price; }
        else { retailOrders++; retailRevenue += r.price; }

        const payLow = r.payment.toLowerCase();
        if (payLow.includes('prepaid') || payLow.includes('pre')) prepaidCount++;
        else if (payLow.includes('cod')) codCount++;

        if (!channelMap[r.channel]) channelMap[r.channel] = { orders: 0, revenue: 0, units: 0 };
        channelMap[r.channel].orders++; channelMap[r.channel].revenue += r.price; channelMap[r.channel].units += r.qty;

        const pKey = r.sku || r.productName;
        if (pKey) {
            if (!productMap[pKey]) productMap[pKey] = { name: r.productName, sku: r.sku, units: 0, revenue: 0, orders: 0 };
            productMap[pKey].units += r.qty; productMap[pKey].revenue += r.price; productMap[pKey].orders++;

            if (!channelProductMap[r.channel]) channelProductMap[r.channel] = {};
            if (!channelProductMap[r.channel][pKey]) channelProductMap[r.channel][pKey] = { name: r.productName, sku: r.sku, units: 0, revenue: 0, orders: 0 };
            channelProductMap[r.channel][pKey].units += r.qty;
            channelProductMap[r.channel][pKey].revenue += r.price;
            channelProductMap[r.channel][pKey].orders++;
        }

        if (r.qComChannel) {
            if (!qComMap[r.qComChannel]) qComMap[r.qComChannel] = { orders: 0, revenue: 0, units: 0 };
            qComMap[r.qComChannel].orders++; qComMap[r.qComChannel].revenue += r.price; qComMap[r.qComChannel].units += r.qty;
            if (pKey) {
                if (!qComProductMap[r.qComChannel]) qComProductMap[r.qComChannel] = {};
                if (!qComProductMap[r.qComChannel][pKey]) qComProductMap[r.qComChannel][pKey] = { name: r.productName, sku: r.sku, units: 0, revenue: 0, orders: 0 };
                qComProductMap[r.qComChannel][pKey].units += r.qty;
                qComProductMap[r.qComChannel][pKey].revenue += r.price;
                qComProductMap[r.qComChannel][pKey].orders++;
            }
        }

        if (r.state) { if (!stateMap[r.state]) stateMap[r.state] = { orders: 0, revenue: 0 }; stateMap[r.state].orders++; stateMap[r.state].revenue += r.price; }
        if (r.dateKey) { if (!dailyMap[r.dateKey]) dailyMap[r.dateKey] = { orders: 0, revenue: 0, units: 0 }; dailyMap[r.dateKey].orders++; dailyMap[r.dateKey].revenue += r.price; dailyMap[r.dateKey].units += r.qty; }
        if (r.status) statusMap[r.status] = (statusMap[r.status] || 0) + 1;
    });

    // Top products with RPU
    const topProducts = Object.values(productMap)
        .map(p => ({ ...p, rpu: p.units > 0 ? Math.round((p.revenue / p.units) * 100) / 100 : 0 }))
        .sort((a, b) => b.units - a.units)
        .slice(0, 15);

    // Product mix (top 10 by revenue %)
    const allRevenue = totalRevenue || 1;
    const productMix = Object.values(productMap)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10)
        .map(p => ({ name: p.name || p.sku, sku: p.sku, revenue: Math.round(p.revenue), pct: Math.round((p.revenue / allRevenue) * 1000) / 10 }));
    const topRevenue = productMix.reduce((s, p) => s + p.revenue, 0);
    if (totalRevenue > topRevenue) {
        productMix.push({ name: 'Others', sku: '', revenue: Math.round(totalRevenue - topRevenue), pct: Math.round(((totalRevenue - topRevenue) / allRevenue) * 1000) / 10 });
    }

    const channels = Object.entries(channelMap).map(([name, d]) => ({ name, ...d })).sort((a, b) => b.revenue - a.revenue);
    const topStates = Object.entries(stateMap).map(([name, d]) => ({ name, ...d })).sort((a, b) => b.orders - a.orders).slice(0, 10);
    const dailyTrend = Object.entries(dailyMap).map(([date, d]) => ({ date, ...d })).sort((a, b) => a.date.localeCompare(b.date));

    const channelTopProducts = Object.entries(channelProductMap)
        .map(([channel, prods]) => ({ channel, products: Object.values(prods).sort((a, b) => b.units - a.units).slice(0, 5) }))
        .sort((a, b) => (channelMap[b.channel]?.revenue || 0) - (channelMap[a.channel]?.revenue || 0));

    const qComBreakdown = Object.entries(qComMap).map(([name, d]) => ({ name, ...d, revenue: Math.round(d.revenue * 100) / 100 })).sort((a, b) => b.revenue - a.revenue);
    const qComTopProducts = Object.entries(qComProductMap)
        .map(([channel, prods]) => ({ channel, products: Object.values(prods).sort((a, b) => b.units - a.units).slice(0, 5) }))
        .sort((a, b) => (qComMap[b.channel]?.revenue || 0) - (qComMap[a.channel]?.revenue || 0));

    // Cancellation analysis
    const cancellationRate = totalOrders > 0 ? Math.round((cancelledOrders / totalOrders) * 1000) / 10 : 0;
    const cancellationByChannel = Object.entries(cancelledByChannel)
        .filter(([, d]) => d.cancelled > 0)
        .map(([name, d]) => ({ name, cancelled: d.cancelled, total: d.total, rate: Math.round((d.cancelled / d.total) * 1000) / 10 }))
        .sort((a, b) => b.cancelled - a.cancelled);
    const topCancelledProducts = Object.values(cancelledProductMap).sort((a, b) => b.orders - a.orders).slice(0, 10);

    // Day count for velocity
    const dates = Object.keys(dailyMap).sort();
    const dayCount = dates.length > 1
        ? Math.max(1, Math.ceil((new Date(dates[dates.length - 1]).getTime() - new Date(dates[0]).getTime()) / 86400000) + 1)
        : 1;

    return {
        summary: {
            totalOrders, totalRevenue: Math.round(totalRevenue * 100) / 100, totalUnits,
            avgOrderValue: totalOrders > 0 ? Math.round((totalRevenue / totalOrders) * 100) / 100 : 0,
            uniqueSKUs: Object.keys(productMap).length,
        },
        retailVsBulk: {
            retail: { orders: retailOrders, revenue: Math.round(retailRevenue * 100) / 100 },
            bulk: { orders: bulkOrders, revenue: Math.round(bulkRevenue * 100) / 100 },
        },
        payment: { prepaid: prepaidCount, cod: codCount },
        channels, topProducts, productMix, topStates, dailyTrend,
        channelTopProducts, statusBreakdown: statusMap,
        qComBreakdown, qComTopProducts,
        cancellation: {
            total: cancelledOrders, revenue: Math.round(cancelledRevenue), rate: cancellationRate,
            byChannel: cancellationByChannel, topProducts: topCancelledProducts,
        },
        productMap, channelMap, dayCount,
    };
}

// GET /api/sales  → list sheets
// GET /api/sales?sheet=Jan&compareSheet=Dec&channel=B2B&...
export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const sheetName = searchParams.get('sheet');

        if (!sheetName) {
            const result = await callSalesScript({ action: 'listSheets' });
            if (!result.success) return NextResponse.json({ error: result.error }, { status: 500 });
            return NextResponse.json({ sheets: result.sheets });
        }

        const fChannel = searchParams.get('channel') || '';
        const fOrderType = searchParams.get('orderType') || '';
        const fStatus = searchParams.get('status') || '';
        const fState = searchParams.get('state') || '';
        const fPayment = searchParams.get('payment') || '';
        const fQCom = searchParams.get('qcom') || '';
        const compareSheet = searchParams.get('compareSheet') || '';

        // ─── Fetch current sheet ─────────────────────────────────
        const result = await callSalesScript({ action: 'getSheetData', sheetName });
        if (!result.success) return NextResponse.json({ error: result.error }, { status: 500 });

        const headers: string[] = result.headers || [];
        const rows: unknown[][] = result.data || [];

        const { parsed, filterOptions } = parseRows(headers, rows);

        // Apply filters
        const filtered = parsed.filter(r => {
            if (fChannel && r.channel !== fChannel) return false;
            if (fOrderType && r.orderType !== fOrderType) return false;
            if (fStatus && r.status !== fStatus) return false;
            if (fState && r.state !== fState) return false;
            if (fPayment && r.payment.toLowerCase() !== fPayment.toLowerCase()) return false;
            if (fQCom) { if (fQCom === '_none_' ? r.qComChannel : r.qComChannel !== fQCom) return false; }
            return true;
        });

        const agg = aggregateRows(filtered);

        // ─── MoM comparison (channel growth) ─────────────────────
        let channelGrowth: { name: string; currentRev: number; prevRev: number; growthPct: number }[] | undefined;
        if (compareSheet) {
            try {
                const cmpResult = await callSalesScript({ action: 'getSheetData', sheetName: compareSheet });
                if (cmpResult.success) {
                    const cmpHeaders: string[] = cmpResult.headers || [];
                    const cmpRows: unknown[][] = cmpResult.data || [];
                    const { parsed: cmpParsed } = parseRows(cmpHeaders, cmpRows);
                    const cmpAgg = aggregateRows(cmpParsed);

                    const allChNames = new Set([...Object.keys(agg.channelMap), ...Object.keys(cmpAgg.channelMap)]);
                    channelGrowth = Array.from(allChNames).map(name => {
                        const cur = agg.channelMap[name]?.revenue || 0;
                        const prev = cmpAgg.channelMap[name]?.revenue || 0;
                        const growthPct = prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : (cur > 0 ? 100 : 0);
                        return { name, currentRev: Math.round(cur), prevRev: Math.round(prev), growthPct };
                    }).sort((a, b) => b.currentRev - a.currentRev);
                }
            } catch { /* comparison is optional */ }
        }

        // ─── Stock velocity + reorder alerts ─────────────────────
        let stockVelocity: {
            sku: string; name: string; closingStock: number;
            dailyVelocity: number; daysRemaining: number | null;
            alert: 'critical' | 'warning' | 'ok' | 'no-sales';
        }[] | undefined;

        try {
            const fgData = await fetchViaAppsScript(FG_SHEET_NAME);
            if (fgData) {
                const fgStocks = parseFGStock(fgData);

                // Build sales lookup by SKU AND by normalized product name
                const skuSalesMap = new Map<string, { units: number; name: string }>();
                const nameSalesMap = new Map<string, { units: number; name: string }>();

                const normalizeName = (n: string) => n.toLowerCase().replace(/\d+\s*(g|gm|gms|gram|grams|kg|ml|l|pcs|pack|pc|pouch|bottle|sachet|box|jar)\b/gi, '').replace(/[^a-z]/g, '').trim();

                for (const [key, val] of Object.entries(agg.productMap)) {
                    skuSalesMap.set(key, { units: val.units, name: val.name });
                    const norm = normalizeName(val.name);
                    if (norm) {
                        const existing = nameSalesMap.get(norm);
                        if (existing) { existing.units += val.units; }
                        else { nameSalesMap.set(norm, { units: val.units, name: val.name }); }
                    }
                }

                stockVelocity = fgStocks
                    .filter(fg => fg.closingStock > 0 || skuSalesMap.has(fg.sku))
                    .map(fg => {
                        // Try SKU match first, then fuzzy name match
                        let sales = skuSalesMap.get(fg.sku);
                        if (!sales || sales.units === 0) {
                            const fgNorm = normalizeName(fg.name);
                            if (fgNorm) sales = nameSalesMap.get(fgNorm) || sales;
                        }

                        const totalUnits = sales?.units || 0;
                        const dailyVelocity = agg.dayCount > 0 ? Math.round((totalUnits / agg.dayCount) * 10) / 10 : 0;
                        const daysRemaining = dailyVelocity > 0 ? Math.round((fg.closingStock / dailyVelocity) * 10) / 10 : null;

                        let alert: 'critical' | 'warning' | 'ok' | 'no-sales' = 'ok';
                        if (dailyVelocity === 0) alert = 'no-sales';
                        else if (daysRemaining !== null && daysRemaining < 3) alert = 'critical';
                        else if (daysRemaining !== null && daysRemaining < 7) alert = 'warning';

                        // Build a display name: use FG name + weight from SKU to differentiate variants
                        const skuWeight = fg.sku.match(/-(\d+)$/)?.[1];
                        const baseName = (fg.name || sales?.name || fg.sku).replace(/\s*\d+\s*(g|gm|gms|gram|kg|ml)\s*$/i, '').trim();
                        const displayName = skuWeight ? `${baseName} ${skuWeight}g` : (fg.name || sales?.name || fg.sku);

                        return {
                            sku: fg.sku, name: displayName,
                            closingStock: fg.closingStock, dailyVelocity,
                            daysRemaining, alert,
                        };
                    })
                    .sort((a, b) => {
                        const order = { critical: 0, warning: 1, ok: 2, 'no-sales': 3 };
                        if (order[a.alert] !== order[b.alert]) return order[a.alert] - order[b.alert];
                        return b.dailyVelocity - a.dailyVelocity;
                    });
            }
        } catch { /* stock data is optional enhancement */ }

        // Remove internal-only maps from response
        const { productMap: _pm, channelMap: _cm, dayCount: _dc, ...cleanAgg } = agg;
        void _pm; void _cm; void _dc;

        return NextResponse.json({
            sheetName,
            totalRows: rows.length,
            filteredRows: filtered.length,
            filterOptions: {
                channels: Array.from(filterOptions.channels).sort(),
                orderTypes: Array.from(filterOptions.orderTypes).sort(),
                statuses: Array.from(filterOptions.statuses).sort(),
                states: Array.from(filterOptions.states).sort(),
                payments: Array.from(filterOptions.payments).sort(),
                qComChannels: Array.from(filterOptions.qComChannels).sort(),
            },
            ...cleanAgg,
            channelGrowth,
            stockVelocity,
        });
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
