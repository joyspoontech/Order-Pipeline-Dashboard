import { POLineItem, POGroup, FGStockItem } from '@/types';

export function parsePOSheet(csvText: string): POLineItem[] {
    const lines = csvText.split('\n');
    if (lines.length < 2) return [];

    const items: POLineItem[] = [];

    for (let i = 1; i < lines.length; i++) {
        const row = parseCSVLine(lines[i]);
        if (!row || row.length < 14) continue;

        const channel = (row[1] || '').trim();
        const product = (row[4] || '').trim();
        const poQty = parseFloat(row[6]) || 0;

        // Skip empty/separator rows
        if (!channel && !product && !poQty) continue;
        if (!product) continue;

        items.push({
            date: (row[0] || '').trim(),
            channel,
            poNumber: (row[2] || '').trim(),
            location: (row[3] || '').trim(),
            product,
            internalSKU: (row[5] || '').trim(),
            poQuantity: poQty,
            ready: parseFloat(row[7]) || 0,
            liveStockAvailable: parseFloat(row[8]) || 0,
            balance: parseFloat(row[9]) || 0,
            dispatchDate: (row[10] || '').trim(),
            poExpiryDate: (row[11] || '').trim(),
            finalRemarks: (row[12] || '').trim(),
            status: (row[13] || '').trim(),
            weight: (row[14] || '').trim(),
            rowIndex: i,
        });
    }

    return items;
}

export function groupPOItems(items: POLineItem[]): POGroup[] {
    const grouped = new Map<string, POLineItem[]>();

    for (const item of items) {
        // Group by PO Number if available, else Channel + Location
        const key = item.poNumber
            ? `${item.poNumber}`
            : `${item.channel}-${item.location}-${item.date}`;

        if (!key || key === '--') continue;

        if (!grouped.has(key)) {
            grouped.set(key, []);
        }
        grouped.get(key)!.push(item);
    }

    const groups: POGroup[] = [];

    grouped.forEach((groupItems, key) => {
        const firstItem = groupItems[0];
        const totalQuantity = groupItems.reduce((s, i) => s + i.poQuantity, 0);
        const totalReady = groupItems.reduce((s, i) => s + i.ready, 0);

        let status: POGroup['status'] = 'pending';
        const allDispatched = groupItems.every(i =>
            i.status.toLowerCase() === 'dispatched'
        );
        const allComplete = groupItems.every(i =>
            ['complete', 'dispatched'].includes(i.status.toLowerCase())
        );
        const someReady = totalReady > 0;

        if (allDispatched) status = 'dispatched';
        else if (allComplete) status = 'complete';
        else if (someReady) status = 'partial';

        // Inherit the latest date from items
        const latestDate = groupItems.reduce((latest, item) => {
            if (!item.date) return latest;
            return item.date || latest;
        }, firstItem.date);

        groups.push({
            id: key,
            poNumber: firstItem.poNumber || '-',
            channel: firstItem.channel,
            date: latestDate,
            location: firstItem.location,
            items: groupItems,
            totalQuantity,
            totalReady,
            status,
            dispatchDate: firstItem.dispatchDate,
            poExpiryDate: firstItem.poExpiryDate,
        });
    });

    return groups;
}

export function parseFGSheet(csvText: string): FGStockItem[] {
    const lines = csvText.split('\n');
    if (lines.length < 3) return [];

    const stocks: FGStockItem[] = [];
    let lastProductName = '';

    for (let i = 2; i < lines.length; i++) {
        const row = parseCSVLine(lines[i]);
        if (!row || row.length < 3) continue;

        const sku = (row[0] || '').trim();
        if (!sku) continue;

        const rawName = (row[1] || '').trim();
        if (rawName) lastProductName = rawName;
        const productName = rawName || lastProductName;
        const weight = (row[2] || '').trim();

        // Find the last non-empty numeric value in the row (latest closing stock)
        let closingStock = 0;
        for (let j = row.length - 1; j >= 3; j--) {
            const val = parseFloat(row[j]);
            if (!isNaN(val)) {
                closingStock = val;
                break;
            }
        }

        stocks.push({
            internalSKU: sku,
            productName,
            weight,
            closingStock,
        });
    }

    return stocks;
}

function parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            result.push(current);
            current = '';
        } else if (char === '\r') {
            // skip
        } else {
            current += char;
        }
    }

    result.push(current);
    return result;
}
