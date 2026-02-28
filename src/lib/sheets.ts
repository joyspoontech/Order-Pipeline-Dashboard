import path from 'path';
import fs from 'fs';

// ─── Config ────────────────────────────────────────────────────────
export const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1WF4gr_nS8G8LmMvW9KIn-6JZOockTpYGXQIsgjqL0Us';
export const PO_SHEET_NAME = process.env.PO_SHEET_NAME || 'Copy of Feb.';
export const FG_SHEET_NAME = process.env.FG_SHEET_NAME || 'FG';

// Apps Script Web App URL
export const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL || '';

// ─── Published CSV URLs (for reading data) ─────────────────────────
const PUB_BASE = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSvRzwdQrHauF3t6zgNofHZItwMCUFpaXLKZI_CFR43aD4ieq1rynevgLVsw9vONSjChndXQoWBwkB0/pub';

export const SHEET_URLS = {
    poData: `${PUB_BASE}?gid=1963220619&single=true&output=csv`,
    fgData: `${PUB_BASE}?gid=1473227055&single=true&output=csv`,
};

// ─── Local CSV file paths (fallback) ───────────────────────────────
const PROJECT_ROOT = path.resolve(process.cwd(), '..');
export const LOCAL_FILES = {
    poData: path.join(PROJECT_ROOT, 'Order pipeline - Joyspoon  - Copy of Feb. (3).csv'),
    fgData: path.join(PROJECT_ROOT, 'Order pipeline - Joyspoon  - FG (3).csv'),
};

// ─── Fetch via Apps Script (real-time, no cache) ───────────────────
export async function fetchViaAppsScript(sheetName: string): Promise<unknown[][] | null> {
    if (!APPS_SCRIPT_URL) return null;

    try {
        const res = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'getSheetData', sheetName }),
        });

        if (!res.ok) return null;
        const json = await res.json();
        if (json.success && json.data) return json.data;
    } catch (e) {
        console.warn(`Apps Script read failed for ${sheetName}:`, e);
    }
    return null;
}

// ─── Fetch via published CSV (fallback) ────────────────────────────
export async function fetchCSV(url: string, localFallback: string): Promise<string> {
    try {
        const bustUrl = `${url}&_t=${Date.now()}`;
        const res = await fetch(bustUrl, {
            cache: 'no-store',
            headers: {
                'User-Agent': 'Mozilla/5.0',
                'Accept': 'text/csv,text/plain,*/*',
            },
        });
        if (res.ok) {
            const text = await res.text();
            if (text && text.length > 10) return text;
        }
    } catch (e) {
        console.warn('Remote fetch failed, using local file:', e);
    }

    if (fs.existsSync(localFallback)) {
        return fs.readFileSync(localFallback, 'utf-8');
    }

    throw new Error(`Cannot fetch data from remote or local file: ${localFallback}`);
}
