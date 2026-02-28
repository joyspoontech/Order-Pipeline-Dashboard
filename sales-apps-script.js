// =============================================================
//  GOOGLE APPS SCRIPT — Sales Data (Read-Only)
//  Deploy on the Sales Google Spreadsheet
//  
//  DEPLOY: Extensions → Apps Script → Paste → Deploy → 
//          New Deployment → Web App → Anyone → Deploy
//          Copy the URL → Set as SALES_APPS_SCRIPT_URL in .env.local
// =============================================================

function doPost(e) {
    try {
        var data = JSON.parse(e.postData.contents);
        var action = data.action;

        if (action === 'listSheets') return listSheets();
        if (action === 'getSheetData') return getSheetData(data);

        return jsonResponse({ success: false, error: 'Unknown action: ' + action });
    } catch (err) {
        return jsonResponse({ success: false, error: err.toString() });
    }
}

// ─── List all sheet tab names ──────────────────────────────────────
function listSheets() {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheets = ss.getSheets().map(function (s) {
        return {
            name: s.getName(),
            rows: s.getLastRow(),
        };
    });
    return jsonResponse({ success: true, sheets: sheets });
}

// ─── Read all data from a specific sheet tab ───────────────────────
function getSheetData(data) {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(data.sheetName);
    if (!sheet) {
        return jsonResponse({ success: false, error: 'Sheet not found: ' + data.sheetName });
    }

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();

    if (lastRow === 0 || lastCol === 0) {
        return jsonResponse({ success: true, data: [], headers: [] });
    }

    // Read headers (row 1)
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
        .map(function (h) { return String(h || '').trim(); });

    // Read data rows (row 2 onwards)
    var values = [];
    if (lastRow > 1) {
        values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    }

    return jsonResponse({
        success: true,
        headers: headers,
        data: values,
        rowCount: values.length,
        sheetName: data.sheetName,
    });
}

// ─── Health check ──────────────────────────────────────────────────
function doGet(e) {
    return jsonResponse({
        status: 'ok',
        version: 'v1',
        type: 'sales',
        message: 'Joyspoon Sales Data API',
    });
}

function jsonResponse(obj) {
    return ContentService.createTextOutput(JSON.stringify(obj))
        .setMimeType(ContentService.MimeType.JSON);
}
