import { NextResponse } from 'next/server';
import {
    fetchViaAppsScript,
    fetchCSV,
    SHEET_URLS,
    LOCAL_FILES,
    PO_SHEET_NAME,
    FG_SHEET_NAME,
} from '@/lib/sheets';
import { parsePOSheet, groupPOItems, parseFGSheet } from '@/lib/parseCSV';
import type { DashboardData, POLineItem, FGStockItem } from '@/types';

export const dynamic = 'force-dynamic';

// ─── Parse PO data from Apps Script 2D array ───────────────────────
function parsePOFromAPI(rows: unknown[][]): POLineItem[] {
    if (rows.length < 2) return [];

    const headers = rows[0].map((h: unknown) => String(h || '').trim().toLowerCase());

    // Flexible column finder: exact match first, then "contains" fallback
    const col = (name: string): number => {
        const n = name.toLowerCase();
        const exact = headers.indexOf(n);
        if (exact >= 0) return exact;
        return headers.findIndex(h => h.includes(n) || n.includes(h));
    };

    const items: POLineItem[] = [];
    for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const channel = String(r[col('channel')] || '').trim();
        const product = String(r[col('product')] || '').trim();
        const poQty = parseFloat(String(r[col('po quantity')] || '')) || 0;

        if (!channel && !product && !poQty) continue;
        if (!product) continue;

        items.push({
            date: String(r[col('date')] || '').trim(),
            channel,
            poNumber: String(r[col('po number')] || '').trim(),
            location: String(r[col('location')] || '').trim(),
            product,
            internalSKU: String(r[col('internal sku')] || '').trim(),
            poQuantity: poQty,
            ready: parseFloat(String(r[col('ready')] || '')) || 0,
            liveStockAvailable: parseFloat(String(r[col('live stock available')] || '')) || 0,
            balance: parseFloat(String(r[col('balance')] || '')) || 0,
            dispatchDate: String(r[col('dispatch date')] || '').trim(),
            poExpiryDate: String(r[col('date of po expiry')] || '').trim(),
            finalRemarks: String(r[col('final remarks')] || '').trim(),
            status: String(r[col('status')] || '').trim(),
            weight: col('weight') >= 0 ? String(r[col('weight')] || '').trim() : '',
            rowIndex: i + 1, // 1-indexed (row 1 = header in sheet)
        });
    }
    return items;
}

// ─── Parse FG data from Apps Script 2D array ───────────────────────
function parseFGFromAPI(rows: unknown[][]): FGStockItem[] {
    if (rows.length < 3) return [];
    const stocks: FGStockItem[] = [];
    let lastProductName = '';

    for (let i = 2; i < rows.length; i++) {
        const r = rows[i];
        const sku = String(r[0] || '').trim();
        if (!sku) continue;

        const rawName = String(r[1] || '').trim();
        if (rawName) lastProductName = rawName;
        const weight = String(r[2] || '').trim();

        let closingStock = 0;
        for (let j = r.length - 1; j >= 3; j--) {
            const val = parseFloat(String(r[j]));
            if (!isNaN(val)) { closingStock = val; break; }
        }

        stocks.push({
            internalSKU: sku,
            productName: rawName || lastProductName,
            weight,
            closingStock,
        });
    }
    return stocks;
}

// ─── Build dashboard data ──────────────────────────────────────────
function buildDashboard(poItems: POLineItem[], fgStock: FGStockItem[]): DashboardData {
    const poGroups = groupPOItems(poItems);

    for (const group of poGroups) {
        for (const item of group.items) {
            if (item.internalSKU && item.internalSKU !== 'SKU NOT FOUND') {
                const fg = fgStock.find(s => s.internalSKU === item.internalSKU);
                if (fg) item.liveStockAvailable = fg.closingStock;
            }
        }
    }

    return {
        activePOs: poGroups.filter(g => g.status !== 'dispatched'),
        dispatchedPOs: poGroups.filter(g => g.status === 'dispatched'),
        fgStock,
        lastUpdated: new Date().toISOString(),
    };
}

// ─── Route handler ─────────────────────────────────────────────────
export async function GET() {
    try {
        // Try 1: Apps Script (real-time, no cache delay)
        try {
            const [poData, fgData] = await Promise.all([
                fetchViaAppsScript(PO_SHEET_NAME),
                fetchViaAppsScript(FG_SHEET_NAME),
            ]);

            if (poData && fgData) {
                const poItems = parsePOFromAPI(poData);
                const fgStock = parseFGFromAPI(fgData);
                return NextResponse.json(buildDashboard(poItems, fgStock));
            }
        } catch (e) {
            console.warn('Apps Script read failed:', e);
        }

        // Try 2: Published CSV (up to 5 min cache)
        const [poCsv, fgCsv] = await Promise.all([
            fetchCSV(SHEET_URLS.poData, LOCAL_FILES.poData),
            fetchCSV(SHEET_URLS.fgData, LOCAL_FILES.fgData),
        ]);

        const poItems = parsePOSheet(poCsv);
        const fgStock = parseFGSheet(fgCsv);
        return NextResponse.json(buildDashboard(poItems, fgStock));
    } catch (error) {
        console.error('Error fetching dashboard data:', error);
        return NextResponse.json(
            { error: 'Failed to fetch data from Google Sheets' },
            { status: 500 }
        );
    }
}
