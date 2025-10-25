#!/usr/bin/env node

/**
 * scripts/pushAppsScript.js
 *
 * CLI usage:
 *   node scripts/pushAppsScript.js <tenantSlug> <targetSpreadsheetId>
 *
 * What this does:
 * 1) Accepts tenantSlug and targetSpreadsheetId from CLI args
 * 2) Attempts to programmatically create/update Apps Script project
 * 3) Falls back to manual instructions if automatic deployment fails
 * 4) Provides clasp CLI commands for manual deployment
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
require('dotenv').config();

// ---- Configuration and Validation -----------------------------------------------------------
const [tenantSlug, targetSpreadsheetId] = process.argv.slice(2);

if (!tenantSlug || !targetSpreadsheetId) {
  console.error('❌ Missing arguments. Usage: node scripts/pushAppsScript.js <tenantSlug> <targetSpreadsheetId>');
  console.error('   Example: node scripts/pushAppsScript.js marios-pizza 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  process.exit(1);
}

const {
  GOOGLE_CLIENT_EMAIL,
  GOOGLE_PRIVATE_KEY,
} = process.env;

if (!GOOGLE_CLIENT_EMAIL || !GOOGLE_PRIVATE_KEY) {
  console.error('❌ Missing GOOGLE_CLIENT_EMAIL or GOOGLE_PRIVATE_KEY in environment');
  console.error('   These are required for Google Apps Script API access.');
  process.exit(1);
}

// ---- Apps Script Template Processing -----------------------------------------------
function getAppsScriptTemplate() {
  const templatePath = path.join(__dirname, '../templates/apps-script/GOOGLE_APPS_SCRIPT_BACKEND.js');
  
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Apps Script template not found at: ${templatePath}`);
  }

  let template = fs.readFileSync(templatePath, 'utf8');
  
  // Replace placeholders with actual values
  template = template
    .replace(/{{TENANT_SLUG}}/g, tenantSlug)
    .replace(/{{RESTAURANT_NAME}}/g, tenantSlug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()))
    .replace(/{{SPREADSHEET_ID}}/g, targetSpreadsheetId);
  
  return template;
}

// ---- Programmatic Apps Script Deployment (Commented Out) -------------------------
/*
// NOTE: This section shows how to programmatically deploy Apps Script using googleapis
// Uncomment and modify if you have proper OAuth setup and want automatic deployment

const { google } = require('googleapis');

async function deployAppsScriptProgrammatically() {
  try {
    console.log('🤖 Attempting programmatic Apps Script deployment...');
    
    // Initialize Google Auth
    const auth = new google.auth.GoogleAuth({
      credentials: {
        type: 'service_account',
        project_id: process.env.GOOGLE_PROJECT_ID,
        private_key_id: process.env.GOOGLE_PRIVATE_KEY_ID,
        private_key: GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        client_email: GOOGLE_CLIENT_EMAIL,
        client_id: process.env.GOOGLE_CLIENT_ID,
        auth_uri: 'https://accounts.google.com/o/oauth2/auth',
        token_uri: 'https://oauth2.googleapis.com/token',
        auth_provider_x509_cert_url: 'https://www.googleapis.com/oauth2/v1/certs',
        client_x509_cert_url: `https://www.googleapis.com/robot/v1/metadata/x509/${encodeURIComponent(GOOGLE_CLIENT_EMAIL)}`
      },
      scopes: [
        'https://www.googleapis.com/auth/script.projects',
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/drive'
      ]
    });

    const script = google.script({ version: 'v1', auth });
    
    // Create or get existing Apps Script project
    let scriptId;
    try {
      const createResponse = await script.projects.create({
        requestBody: {
          title: `${tenantSlug} - QR Menu Backend`,
          parentId: targetSpreadsheetId
        }
      });
      scriptId = createResponse.data.scriptId;
      console.log(`✅ Apps Script project created: ${scriptId}`);
    } catch (error) {
      if (error.message.includes('already exists')) {
        // Try to find existing project
        console.log('⚠️  Project may already exist, attempting to find it...');
        // This would require additional logic to find existing project
        throw new Error('Automatic project detection not implemented. Use manual deployment.');
      }
      throw error;
    }

    // Update project content
    const template = getAppsScriptTemplate();
    await script.projects.updateContent({
      scriptId,
      requestBody: {
        files: [{
          name: 'Code',
          type: 'SERVER_JS',
          source: template
        }]
      }
    });
    console.log('✅ Apps Script code updated');

    // Create deployment
    const deploymentResponse = await script.projects.deployments.create({
      scriptId,
      requestBody: {
        versionNumber: 1,
        description: `QR Menu Backend for ${tenantSlug}`,
        manifestFileName: 'appsscript'
      }
    });

    const deploymentId = deploymentResponse.data.deploymentId;
    const webAppUrl = `https://script.google.com/macros/s/${scriptId}/exec`;
    
    console.log(`✅ Deployment created: ${deploymentId}`);
    console.log(`🌐 Web App URL: ${webAppUrl}`);
    
    return { scriptId, deploymentId, webAppUrl };
    
  } catch (error) {
    console.error('❌ Programmatic deployment failed:', error.message);
    throw error;
  }
}
*/

// ---- Manual Deployment Instructions -----------------------------------------------
function printManualDeploymentInstructions() {
  console.log('\n📋 Manual Apps Script Deployment Instructions:');
  console.log('=' .repeat(60));
  
  console.log('\n🔧 Prerequisites:');
  console.log('1. Install clasp globally: npm install -g @google/clasp');
  console.log('2. Login to clasp: clasp login');
  console.log('3. Ensure you have access to the target spreadsheet');
  
  console.log('\n📝 Step-by-step deployment:');
  
  console.log('\n1️⃣ Create a new directory for this tenant:');
  console.log(`   mkdir -p temp-deployments/${tenantSlug}`);
  console.log(`   cd temp-deployments/${tenantSlug}`);
  
  console.log('\n2️⃣ Initialize clasp project:');
  console.log(`   clasp create --type sheets --title "${tenantSlug} - QR Menu Backend" --parentId ${targetSpreadsheetId}`);
  
  console.log('\n3️⃣ Copy the Apps Script template:');
  console.log(`   cp ../../templates/apps-script/GOOGLE_APPS_SCRIPT_BACKEND.js Code.js`);
  
  console.log('\n4️⃣ Customize the template (replace placeholders):');
  console.log(`   # Replace {{TENANT_SLUG}} with: ${tenantSlug}`);
  console.log(`   # Replace {{RESTAURANT_NAME}} with: ${tenantSlug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}`);
  console.log(`   # Replace {{SPREADSHEET_ID}} with: ${targetSpreadsheetId}`);
  
  console.log('\n5️⃣ Push the code to Google Apps Script:');
  console.log('   clasp push');
  
  console.log('\n6️⃣ Deploy as web app:');
  console.log('   clasp deploy --deploymentId NEW');
  
  console.log('\n7️⃣ Get the web app URL:');
  console.log('   clasp deployments');
  
  console.log('\n8️⃣ Update your database with the web app URL:');
  console.log(`   # Example SQL: UPDATE tenants SET apps_script_url = 'https://script.google.com/macros/s/XXXX/exec' WHERE restaurant_slug = '${tenantSlug}';`);
  
  console.log('\n🧹 Cleanup:');
  console.log(`   cd ../..`);
  console.log(`   rm -rf temp-deployments/${tenantSlug}`);
}

// ---- Automated Clasp Deployment (Alternative) -------------------------------------
function printAutomatedClaspCommands() {
  console.log('\n🤖 Automated clasp deployment commands:');
  console.log('=' .repeat(50));
  
  const tempDir = `temp-deployments/${tenantSlug}`;
  const templatePath = path.join(__dirname, '../templates/apps-script/GOOGLE_APPS_SCRIPT_BACKEND.js');
  
  console.log('\n# Create deployment directory and files');
  console.log(`mkdir -p ${tempDir}`);
  console.log(`cd ${tempDir}`);
  
  console.log('\n# Initialize clasp project');
  console.log(`clasp create --type sheets --title "${tenantSlug} - QR Menu Backend" --parentId ${targetSpreadsheetId}`);
  
  console.log('\n# Copy and customize template');
  console.log(`cp ${templatePath} Code.js`);
  console.log(`# Edit Code.js to replace placeholders:`);
  console.log(`# {{TENANT_SLUG}} -> ${tenantSlug}`);
  console.log(`# {{RESTAURANT_NAME}} -> ${tenantSlug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}`);
  console.log(`# {{SPREADSHEET_ID}} -> ${targetSpreadsheetId}`);
  
  console.log('\n# Deploy');
  console.log('clasp push');
  console.log('clasp deploy --deploymentId NEW');
  
  console.log('\n# Get deployment URL');
  console.log('clasp deployments');
  
  console.log('\n# Cleanup');
  console.log('cd ../..');
  console.log(`rm -rf ${tempDir}`);
}

// ---- Main Execution ---------------------------------------------------------------
async function main() {
  console.log('🚀 Apps Script Deployment Helper');
  console.log(`📦 Tenant: ${tenantSlug}`);
  console.log(`📊 Target Spreadsheet: ${targetSpreadsheetId}`);
  
  // Check if template exists
  const templatePath = path.join(__dirname, '../templates/apps-script/GOOGLE_APPS_SCRIPT_BACKEND.js');
  if (!fs.existsSync(templatePath)) {
    console.error(`❌ Apps Script template not found at: ${templatePath}`);
    process.exit(1);
  }
  
  console.log('✅ Apps Script template found');
  
  // Try programmatic deployment (commented out for now)
  /*
  try {
    const result = await deployAppsScriptProgrammatically();
    console.log('🎉 Programmatic deployment successful!');
    console.log(`🌐 Web App URL: ${result.webAppUrl}`);
    return;
  } catch (error) {
    console.log('⚠️  Programmatic deployment failed, falling back to manual instructions');
  }
  */
  
  // Fall back to manual instructions
  console.log('\n⚠️  Automatic deployment not available due to OAuth restrictions.');
  console.log('📋 Please follow the manual deployment instructions below:');
  
  printManualDeploymentInstructions();
  printAutomatedClaspCommands();
  
  console.log('\n💡 Pro tip: You can save the automated commands to a script file:');
  console.log(`   echo '${printAutomatedClaspCommands().replace(/\n/g, '\\n')}' > deploy-${tenantSlug}.sh`);
  console.log(`   chmod +x deploy-${tenantSlug}.sh`);
  console.log(`   ./deploy-${tenantSlug}.sh`);
}

// ---- Run and Error Handling ------------------------------------------------------
main()
  .catch((err) => {
    console.error('💥 Deployment helper failed:', err.message);
    if (process.env.DEBUG_MODE === 'true') {
      console.error(err.stack);
    }
    process.exitCode = 1;
  });
