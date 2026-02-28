// =============================================================
//  GOOGLE APPS SCRIPT v2 — Header-based column lookup
//  No hardcoded column numbers. Finds columns by header name.
//  Dispatch is handled by n8n, not this script.
//  
//  REDEPLOY: Extensions → Apps Script → Paste → Deploy → 
//            Manage Deployments → Edit (pencil) → Version: New → Deploy
// =============================================================

function doPost(e) {
    try {
        var data = JSON.parse(e.postData.contents);
        var action = data.action;

        if (action === 'updateCell') return updateCellByHeader(data);
        if (action === 'getSheetData') return getSheetData(data);

        return jsonResponse({ success: false, error: 'Unknown action: ' + action });
    } catch (err) {
        return jsonResponse({ success: false, error: err.toString() });
    }
}

// ─── Find column by header name (case-insensitive) ─────────────────
function findColumnByHeader(sheet, headerName) {
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    for (var i = 0; i < headers.length; i++) {
        if (String(headers[i]).trim().toLowerCase() === String(headerName).trim().toLowerCase()) {
            return i + 1; // 1-indexed
        }
    }
    return -1;
}

// ─── Update a cell using header name ───────────────────────────────
var SPREADSHEET_ID = '1mesnHJjI935Y73_-9IHlqVj9ZgCNHH-8wDP3XsnW9BA';

function updateCellByHeader(data) {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(data.sheetName);
    if (!sheet) return jsonResponse({ success: false, error: 'Sheet not found: ' + data.sheetName });

    var col = findColumnByHeader(sheet, data.headerName);
    if (col === -1) {
        return jsonResponse({ success: false, error: 'Header not found: ' + data.headerName });
    }

    sheet.getRange(data.row, col).setValue(data.value);
    return jsonResponse({ success: true, header: data.headerName, col: col, row: data.row });
}

// ─── Read entire sheet data (real-time, no cache) ──────────────────
function getSheetData(data) {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(data.sheetName);
    if (!sheet) return jsonResponse({ success: false, error: 'Sheet not found: ' + data.sheetName });

    var values = sheet.getDataRange().getValues();
    return jsonResponse({ success: true, data: values });
}

// ─── Health check ──────────────────────────────────────────────────
function doGet(e) {
    return jsonResponse({ status: 'ok', version: 'v2', message: 'Joyspoon PO Dashboard API' });
}

function jsonResponse(obj) {
    return ContentService.createTextOutput(JSON.stringify(obj))
        .setMimeType(ContentService.MimeType.JSON);
}
