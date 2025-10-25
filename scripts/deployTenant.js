#!/usr/bin/env node

/**
 * scripts/deployTenant.js
 *
 * CLI usage:
 *   node scripts/deployTenant.js <tenantId>
 *
 * What this does:
 * 1) Reads tenantId from CLI args
 * 2) Connects to Postgres (DATABASE_URL) and fetches tenant
 * 3) Uses Google Drive API to copy TEMPLATE_SHEET_ID to a new spreadsheet named
 *    "<tenant_slug> - Restaurant" using a service account (GOOGLE_CLIENT_EMAIL, GOOGLE_PRIVATE_KEY)
 * 4) Updates tenants.sheet_id with the newSheetId
 * 5) Prints step-by-step instructions to finish Apps Script deployment
 */

const { google } = require('googleapis');
const { Pool } = require('pg');
const path = require('path');
require('dotenv').config();

// ---- Configuration and Validation -----------------------------------------------------------
const tenantIdFromCli = process.argv[2];
if (!tenantIdFromCli) {
  console.error('❌ Missing tenantId. Usage: node scripts/deployTenant.js <tenantId>');
  process.exit(1);
}

const {
  DATABASE_URL,
  TEMPLATE_SHEET_ID,
  GOOGLE_CLIENT_EMAIL,
  GOOGLE_PRIVATE_KEY,
} = process.env;

if (!DATABASE_URL) {
  console.error('❌ Missing DATABASE_URL in environment');
  process.exit(1);
}

if (!TEMPLATE_SHEET_ID) {
  console.error('❌ Missing TEMPLATE_SHEET_ID in environment');
  process.exit(1);
}

if (!GOOGLE_CLIENT_EMAIL || !GOOGLE_PRIVATE_KEY) {
  console.error('❌ Missing GOOGLE_CLIENT_EMAIL or GOOGLE_PRIVATE_KEY in environment');
  console.error('   Ensure you set a service account email and private key.');
  process.exit(1);
}

// Private keys are often escaped. Normalize to real newlines if needed.
const normalizedPrivateKey = GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n');

// ---- Database Setup ------------------------------------------------------------------------
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

async function fetchTenant(tenantId) {
  const q = `
    SELECT tenant_id, name, owner_email, restaurant_slug, sheet_id, apps_script_url
    FROM tenants
    WHERE tenant_id = $1
  `;
  const { rows } = await pool.query(q, [tenantId]);
  return rows[0];
}

async function updateTenantSheetId(tenantId, sheetId) {
  const q = `
    UPDATE tenants
    SET sheet_id = $2, updated_at = NOW()
    WHERE tenant_id = $1
    RETURNING tenant_id, sheet_id
  `;
  const { rows } = await pool.query(q, [tenantId, sheetId]);
  return rows[0];
}

// ---- Google Auth and Drive Copy ------------------------------------------------------------
function getGoogleAuthClient() {
  // Using JWT service account auth
  const jwtClient = new google.auth.JWT({
    email: GOOGLE_CLIENT_EMAIL,
    key: normalizedPrivateKey,
    scopes: [
      'https://www.googleapis.com/auth/drive',
      'https://www.googleapis.com/auth/spreadsheets',
    ],
  });
  return jwtClient;
}

async function copyTemplateSpreadsheet(authClient, templateId, newName) {
  const drive = google.drive({ version: 'v3', auth: authClient });

  const res = await drive.files.copy({
    fileId: templateId,
    requestBody: {
      name: newName,
      // Optionally you can set parents: ['folderId'] to place into a folder
    },
    fields: 'id, name, webViewLink'
  });

  if (!res.data || !res.data.id) {
    throw new Error('Google Drive copy returned no file id');
  }

  return {
    newSheetId: res.data.id,
    name: res.data.name,
    webViewLink: res.data.webViewLink,
  };
}

// ---- Main Flow ----------------------------------------------------------------------------
async function main() {
  console.log('🔧 Deployment script starting...');

  // 1) Fetch tenant
  console.log(`📦 Fetching tenant: ${tenantIdFromCli}`);
  const tenant = await fetchTenant(tenantIdFromCli);
  if (!tenant) {
    throw new Error(`Tenant not found for tenantId=${tenantIdFromCli}`);
  }
  if (!tenant.restaurant_slug) {
    throw new Error('Tenant record is missing restaurant_slug');
  }
  console.log(`✅ Tenant loaded: ${tenant.name} (${tenant.restaurant_slug})`);

  // 2) Google auth
  console.log('🔐 Authorizing Google service account...');
  const auth = getGoogleAuthClient();
  await auth.authorize();
  console.log('✅ Google auth successful');

  // 3) Copy template spreadsheet
  const newSpreadsheetName = `${tenant.restaurant_slug} - Restaurant`;
  console.log(`📋 Copying template spreadsheet (${TEMPLATE_SHEET_ID}) -> "${newSpreadsheetName}" ...`);
  const { newSheetId, webViewLink } = await copyTemplateSpreadsheet(auth, TEMPLATE_SHEET_ID, newSpreadsheetName);
  console.log(`✅ Spreadsheet copied: ${newSheetId}`);
  if (webViewLink) {
    console.log(`🔗 Open spreadsheet: ${webViewLink}`);
  } else {
    console.log(`🔗 Open spreadsheet: https://docs.google.com/spreadsheets/d/${newSheetId}/edit`);
  }

  // 4) Update tenant with new sheet id
  console.log('🗄️ Updating tenant record with new sheet id...');
  const updated = await updateTenantSheetId(tenant.tenant_id, newSheetId);
  console.log(`✅ Tenant updated: tenantId=${updated.tenant_id}, sheet_id=${updated.sheet_id}`);

  // 5) Print instructions for next steps
  console.log('\n📝 Next steps to finish deployment:');
  console.log('A) Open the new spreadsheet in your browser');
  console.log('B) Go to Extensions → Apps Script');
  console.log('C) Create a script file and paste the contents of templates/apps-script/GOOGLE_APPS_SCRIPT_BACKEND.js');
  console.log('   - Alternatively, you can use clasp to push the script programmatically');
  console.log('D) Deploy the Apps Script as a Web App:');
  console.log('   - Select "Deploy" → "New deployment"');
  console.log('   - Type: Web app');
  console.log('   - Execute as: Me');
  console.log('   - Who has access: Anyone');
  console.log('   - After deploying, copy the Web App URL');
  console.log('E) Update the tenant record with the Apps Script URL (apps_script_url)');
  console.log('   Example SQL:');
  console.log(`   UPDATE tenants SET apps_script_url = 'https://script.google.com/macros/s/XXXX/exec' WHERE tenant_id = '${tenant.tenant_id}';`);

  console.log('\n🎉 Done! Spreadsheet created and tenant record updated.');
}

// ---- Run and Error Handling ----------------------------------------------------------------
main()
  .catch(async (err) => {
    console.error('💥 Deployment failed:', err.message);
    if (process.env.DEBUG_MODE === 'true') {
      console.error(err.stack);
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await pool.end();
    } catch (_) {}
  });
