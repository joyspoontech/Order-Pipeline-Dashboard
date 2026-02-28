export interface POLineItem {
    date: string;
    channel: string;
    poNumber: string;
    location: string;
    product: string;
    internalSKU: string;
    poQuantity: number;
    ready: number;
    liveStockAvailable: number;
    balance: number;
    dispatchDate: string;
    poExpiryDate: string;
    finalRemarks: string;
    status: string;
    weight: string;
    rowIndex: number;
}

export interface POGroup {
    id: string;
    poNumber: string;
    channel: string;
    date: string;
    location: string;
    items: POLineItem[];
    totalQuantity: number;
    totalReady: number;
    status: 'pending' | 'partial' | 'complete' | 'dispatched';
    dispatchDate: string;
    poExpiryDate: string;
}

export interface FGStockItem {
    internalSKU: string;
    productName: string;
    weight: string;
    closingStock: number;
}

export interface DashboardData {
    activePOs: POGroup[];
    dispatchedPOs: POGroup[];
    fgStock: FGStockItem[];
    lastUpdated: string;
}
