/**
 * QR Restaurant Host - Google Apps Script Backend Template
 *
 * DEPLOYMENT INSTRUCTIONS (single-tenant mode):
 * 1) Open the target Google Spreadsheet
 * 2) Go to: Extensions → Apps Script
 * 3) Create a new project (or open the bound project)
 * 4) Paste this entire file into a script file (e.g., Code.js)
 * 5) Configure CONFIG below (restaurant name, sheet names, secrets, etc.)
 * 6) File → Save
 * 7) Deploy → New deployment → Type: Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 *    - Deploy and Copy the Web App URL
 * 8) In your host backend DB, set: tenant.apps_script_url = <copied web app URL>
 *
 * SHARED MODE (optional, for future use):
 * - This template includes getTenantConfig(e) which can read a tenantSlug query param.
 * - In shared mode, implement lookup by tenantSlug (e.g., from a config sheet or map) and return per-tenant config.
 * - For now, single-tenant mode simply returns CONFIG below.
 */

// =============================================================================
// CONFIGURATION (single-tenant defaults)
// Replace these values for the current spreadsheet/restaurant
// =============================================================================
var CONFIG = {
  RESTAURANT_NAME: 'REPLACE_ME',
  MENU_SHEET_NAME: 'Menu',
  ORDERS_SHEET_NAME: 'Orders',
  OWNER_EMAIL: 'owner@example.com',
  ADMIN_SECRET: 'set-a-strong-admin-secret',
  STAFF_SECRET: 'set-a-strong-staff-secret'
};

// If you plan to run this script in shared (multi-tenant) mode bound to a common spreadsheet
// you can implement a config source here (e.g., a sheet named "Tenants" with per-tenant config).
// For now this returns the local CONFIG but can switch based on tenantSlug.
function getTenantConfig(e) {
  var tenantSlug = e && e.parameter && e.parameter.tenantSlug ? e.parameter.tenantSlug : null;

  // Single-tenant default: always return CONFIG. Modify this block for shared mode.
  // Example shared mode sketch:
  // if (tenantSlug) {
  //   var configBySlug = readConfigForTenant(tenantSlug); // implement this
  //   if (configBySlug) return configBySlug;
  // }
  return CONFIG;
}

// =============================================================================
// Web App Entrypoints
// =============================================================================
function doGet(e) {
  try {
    var cfg = getTenantConfig(e);

    var table = (e && e.parameter && e.parameter.table) ? e.parameter.table : null;
    if (!table) {
      return createErrorResponse('Table number is required', 400);
    }

    // Load menu data
    var menuData = getMenuData(cfg);

    // Render minimal HTML menu
    var html = generateMenuPage(cfg, table, menuData);

    return HtmlService.createHtmlOutput(html)
      .setTitle(cfg.RESTAURANT_NAME + ' - Table ' + table)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    Logger.log('doGet error: ' + err);
    return createErrorResponse('Internal server error', 500);
  }
}

function doPost(e) {
  try {
    var cfg = getTenantConfig(e);

    if (!e || !e.postData || !e.postData.contents) {
      return createErrorResponse('Missing request body', 400);
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return createErrorResponse('Invalid JSON body', 400);
    }

    var table = payload.table;
    var items = payload.items;
    var customerInfo = payload.customerInfo || {};

    if (!table || !items || !Array.isArray(items)) {
      return createErrorResponse('Invalid order data', 400);
    }

    var orderId = saveOrder(cfg, table, items, customerInfo);

    return ContentService
      .createTextOutput(JSON.stringify({ success: true, orderId: orderId }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    Logger.log('doPost error: ' + err);
    return createErrorResponse('Failed to process order', 500);
  }
}

// =============================================================================
// Data Access
// =============================================================================
function getMenuData(cfg) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(cfg.MENU_SHEET_NAME);
  if (!sheet) {
    // First-time setup: create the Menu sheet with minimal columns
    sheet = ss.insertSheet(cfg.MENU_SHEET_NAME);
    sheet.getRange(1, 1, 1, 4).setValues([[
      'Name', 'Description', 'Price', 'Category'
    ]]);
    // Sample data
    sheet.getRange(2, 1, 3, 4).setValues([
      ['Burger', 'Beef burger', '12.99', 'Mains'],
      ['Pizza', 'Margherita', '15.99', 'Mains'],
      ['Salad', 'Garden salad', '8.99', 'Starters']
    ]);
  }

  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var items = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue; // skip empty rows
    var item = {};
    for (var j = 0; j < headers.length; j++) {
      var key = String(headers[j]).toLowerCase().replace(/\s+/g, '_');
      item[key] = row[j];
    }
    items.push(item);
  }
  return items;
}

function saveOrder(cfg, table, items, customerInfo) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(cfg.ORDERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(cfg.ORDERS_SHEET_NAME);
    sheet.getRange(1, 1, 1, 7).setValues([[
      'Order ID', 'Table', 'Items', 'Total', 'Customer Info', 'Timestamp', 'Status'
    ]]);
  }

  var orderId = 'ORD-' + new Date().getTime();
  var total = calculateTotal(items);
  var timestamp = new Date();

  sheet.appendRow([
    orderId,
    table,
    JSON.stringify(items),
    total,
    JSON.stringify(customerInfo || {}),
    timestamp.toISOString(),
    'NEW'
  ]);

  // Optional: send owner notification in future (cfg.OWNER_EMAIL)
  // Optional: auth with ADMIN_SECRET/STAFF_SECRET for privileged actions

  return orderId;
}

function calculateTotal(items) {
  var sum = 0;
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var price = parseFloat(item.price || 0);
    var qty = parseInt(item.quantity || item.qty || 1, 10);
    if (!isNaN(price) && !isNaN(qty)) {
      sum += price * qty;
    }
  }
  return Math.round(sum * 100) / 100;
}

// =============================================================================
// Rendering
// =============================================================================
function generateMenuPage(cfg, table, menuData) {
  var itemsHtml = menuData.map(function(item) {
    var name = item.name || 'Item';
    var desc = item.description || '';
    var price = parseFloat(item.price || 0);
    var displayPrice = isNaN(price) ? '$0.00' : ('$' + price.toFixed(2));
    return (
      '<div class="menu-item">\n' +
      '  <h3>' + escapeHtml(name) + '</h3>\n' +
      '  <div class="desc">' + escapeHtml(desc) + '</div>\n' +
      '  <div class="price">' + displayPrice + '</div>\n' +
      '</div>'
    );
  }).join('');

  var html = '' +
'<!DOCTYPE html>\n' +
'<html>\n' +
'<head>\n' +
'  <meta charset="utf-8">\n' +
'  <meta name="viewport" content="width=device-width, initial-scale=1">\n' +
'  <title>' + escapeHtml(cfg.RESTAURANT_NAME) + ' - Table ' + table + '</title>\n' +
'  <style>\n' +
'    body{font-family:Arial,sans-serif;margin:0;padding:16px;background:#f7f7f7;color:#222;}\n' +
'    .container{max-width:720px;margin:0 auto;background:#fff;padding:16px 20px;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,0.06);}\n' +
'    h1{margin:0 0 8px 0;}\n' +
'    .sub{color:#666;margin-bottom:16px;}\n' +
'    .menu-item{border:1px solid #eee;border-radius:8px;padding:12px;margin-bottom:10px;}\n' +
'    .menu-item h3{margin:0 0 4px 0;}\n' +
'    .desc{color:#666;font-size:14px;margin-bottom:6px;}\n' +
'    .price{font-weight:bold;color:#2c5aa0;}\n' +
'    .note{margin-top:16px;color:#666;font-size:13px;}\n' +
'    @media print{.container{box-shadow:none;border:1px solid #eee;}}\n' +
'  </style>\n' +
'</head>\n' +
'<body>\n' +
'  <div class="container">\n' +
'    <h1>' + escapeHtml(cfg.RESTAURANT_NAME) + '</h1>\n' +
'    <div class="sub">Table ' + table + '</div>\n' +
'    <div class="menu">' + itemsHtml + '</div>\n' +
'    <div class="note">Scan generated QR to access this page. Orders submitted will appear in the "' + escapeHtml(cfg.ORDERS_SHEET_NAME) + '" sheet.</div>\n' +
'  </div>\n' +
'</body>\n' +
'</html>';
  return html;
}

// =============================================================================
// Utilities
// =============================================================================
function createErrorResponse(message, statusCode) {
  var output = ContentService.createTextOutput(JSON.stringify({ success: false, error: message }));
  output.setMimeType(ContentService.MimeType.JSON);
  // Apps Script web apps do not support changing status code directly in ContentService
  // but returning JSON keeps QR flows simple. For HTML, switch to HtmlService if desired.
  return output;
}

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Optional helper to initialize sheets
function setup() {
  var cfg = CONFIG; // setup runs in single-tenant context
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var menu = ss.getSheetByName(cfg.MENU_SHEET_NAME) || ss.insertSheet(cfg.MENU_SHEET_NAME);
  if (menu.getLastRow() === 0) {
    menu.getRange(1, 1, 1, 4).setValues([[ 'Name', 'Description', 'Price', 'Category' ]]);
  }

  var orders = ss.getSheetByName(cfg.ORDERS_SHEET_NAME) || ss.insertSheet(cfg.ORDERS_SHEET_NAME);
  if (orders.getLastRow() === 0) {
    orders.getRange(1, 1, 1, 7).setValues([[ 'Order ID', 'Table', 'Items', 'Total', 'Customer Info', 'Timestamp', 'Status' ]]);
  }

  Logger.log('Setup complete.');
}
