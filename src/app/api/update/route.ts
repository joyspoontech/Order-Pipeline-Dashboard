import { NextRequest, NextResponse } from 'next/server';
import { APPS_SCRIPT_URL, PO_SHEET_NAME } from '@/lib/sheets';

export const dynamic = 'force-dynamic';

// Map frontend field names → Google Sheet header names
const FIELD_TO_HEADER: Record<string, string> = {
    ready: 'Ready',
    remarks: 'Final Remarks',
    status: 'Status',
};

export async function POST(req: NextRequest) {
    try {
        if (!APPS_SCRIPT_URL) {
            return NextResponse.json(
                { error: 'Apps Script URL not configured. Set APPS_SCRIPT_URL in .env.local' },
                { status: 503 }
            );
        }

        const body = await req.json();
        const { action, updates } = body;

        if (action === 'updateCells') {
            const results = [];

            for (const update of updates) {
                const headerName = FIELD_TO_HEADER[update.field as string];
                if (!headerName) continue;

                const res = await fetch(APPS_SCRIPT_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'updateCell',
                        sheetName: PO_SHEET_NAME,
                        row: update.rowIndex,
                        headerName,
                        value: update.value,
                    }),
                });

                const result = await res.json();
                results.push(result);
            }

            return NextResponse.json({ success: true, results });
        }

        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    } catch (error) {
        console.error('Error updating sheet:', error);
        return NextResponse.json(
            { error: 'Failed to update Google Sheet' },
            { status: 500 }
        );
    }
}
