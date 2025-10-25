/**
 * QR Restaurant Host - Express Server
 * 
 * Production-ready Express server for QR restaurant menu system
 * 
 * To run locally:
 * - node src/server/index.js
 * - npm run dev (with nodemon for development)
 * 
 * Prerequisites:
 * - PostgreSQL database with 'tenants' table
 * - Environment variables in .env file
 * - npm install express cors dotenv pg qrcode uuid
 */

const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 8000; // Changed default port to 8000
const HOST_BASE_URL = process.env.HOST_BASE_URL || `http://localhost:${PORT}`;

// Database connection (temporarily disabled for testing)
let pool = null;
let dbAvailable = false;
console.log(' Running in development mode without database');

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files from the frontend directory
const frontendPath = path.join(__dirname, '..', 'frontend');
const indexPath = path.join(frontendPath, 'index.html');

// API routes
app.use('/api', require('./routes/api'));

// Serve static files
app.use(express.static(frontendPath));
app.use(express.static(path.join(frontendPath, 'static')));

// Handle SPA routing - serve index.html for all other routes
app.get('*', (req, res) => {
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send('Frontend not found. Please build the React app first.');
  }
});

// File-based storage fallback (data/restaurants.json)
const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const RESTAURANTS_FILE = path.join(DATA_DIR, 'restaurants.json');

function ensureDataFile() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(RESTAURANTS_FILE)) {
      fs.writeFileSync(RESTAURANTS_FILE, JSON.stringify([]), 'utf8');
    }
  } catch (err) {
    console.error('❌ Failed to ensure data file:', err);
  }
}

function readRestaurantsFromFile() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(RESTAURANTS_FILE, 'utf8');
    return JSON.parse(raw || '[]');
  } catch (err) {
    console.error('❌ Error reading restaurants file:', err);
    return [];
  }
}

function writeRestaurantsToFile(data) {
  ensureDataFile();
  try {
    fs.writeFileSync(RESTAURANTS_FILE, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('❌ Error writing restaurants file:', err);
    return false;
  }
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

/**
 * GET /api/restaurants
 * Returns list of restaurants from DB (if available) or from file storage
 */
app.get('/api/restaurants', async (req, res) => {
  try {
    if (dbAvailable) {
      const result = await pool.query('SELECT tenant_id as id, name as restaurant_name, owner_email, restaurant_slug as slug, apps_script_url, created_at FROM tenants ORDER BY created_at DESC');
      const rows = result.rows.map(r => ({
        id: r.id,
        restaurantName: r.restaurant_name,
        ownerEmail: r.owner_email,
        slug: r.slug,
        appsScriptUrl: r.apps_script_url,
        createdAt: r.created_at
      }));
      return res.json(rows);
    }

    // Fallback to file storage
    const restaurants = readRestaurantsFromFile();
    return res.json(restaurants);
  } catch (err) {
    console.error('❌ Error fetching restaurants:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

/**
 * POST /api/restaurants
 * Create a new restaurant record (file-based if DB not available)
 * Body: { restaurantName, ownerName, ownerEmail, phone, address, cuisine, slug }
 */
app.post('/api/restaurants', async (req, res) => {
  try {
    const { restaurantName, ownerName, ownerEmail, phone, address, cuisine, slug } = req.body;

    // Basic validation
    if (!restaurantName || !ownerName || !ownerEmail || !slug) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const slugRegex = /^[a-z0-9-]+$/;
    if (!slugRegex.test(slug)) {
      return res.status(400).json({ success: false, error: 'Invalid slug format' });
    }

    if (dbAvailable) {
      // Check in DB
      const existing = await pool.query('SELECT tenant_id FROM tenants WHERE restaurant_slug = $1', [slug]);
      if (existing.rows.length > 0) {
        return res.status(409).json({ success: false, error: 'Restaurant slug already exists' });
      }

      const tenantId = uuidv4();
      const insert = await pool.query(
        `INSERT INTO tenants (tenant_id, name, owner_email, restaurant_slug, created_at) VALUES ($1,$2,$3,$4,NOW()) RETURNING tenant_id`,
        [tenantId, restaurantName, ownerEmail, slug]
      );

      return res.status(201).json({ success: true, id: insert.rows[0].tenant_id });
    }

    // File storage flow
    const restaurants = readRestaurantsFromFile();
    if (restaurants.find(r => r.slug === slug)) {
      return res.status(409).json({ success: false, error: 'Restaurant slug already exists' });
    }

    const newRestaurant = {
      id: uuidv4(),
      restaurantName,
      ownerName,
      ownerEmail,
      phone: phone || '',
      address: address || '',
      cuisine: cuisine || '',
      slug,
      status: 'active',
      menu: [
        { id: 1, name: 'Chicken Biryani', description: 'Fragrant basmati rice with tender chicken', price: 250, category: 'Main Course', available: true },
        { id: 2, name: 'Butter Chicken', description: 'Creamy tomato curry with tender chicken', price: 280, category: 'Main Course', available: true },
        { id: 3, name: 'Dal Makhani', description: 'Creamy black lentils', price: 180, category: 'Main Course', available: true }
      ],
      settings: { theme: 'default', currency: 'INR', taxRate: 18, serviceCharge: 10 },
      createdAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString()
    };

    restaurants.push(newRestaurant);
    writeRestaurantsToFile(restaurants);

    return res.status(201).json({ success: true, restaurant: newRestaurant });
  } catch (err) {
    console.error('❌ Error creating restaurant:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

/**
 * POST /api/tenants
 * Creates a new tenant record in the database
 * 
 * Body: { name, ownerEmail, restaurantSlug }
 * Returns: { success: true, tenantId }
 */
app.post('/api/tenants', async (req, res) => {
  try {
    const { name, ownerEmail, restaurantSlug } = req.body;

    // Input validation
    if (!name || !ownerEmail || !restaurantSlug) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: name, ownerEmail, restaurantSlug'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(ownerEmail)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid email format'
      });
    }

    // Validate restaurant slug format (alphanumeric and hyphens only)
    const slugRegex = /^[a-z0-9-]+$/;
    if (!slugRegex.test(restaurantSlug)) {
      return res.status(400).json({
        success: false,
        error: 'Restaurant slug must contain only lowercase letters, numbers, and hyphens'
      });
    }

    // Generate unique tenant ID
    const tenantId = uuidv4();

    // Check if restaurant slug already exists
    const existingTenant = await pool.query(
      'SELECT tenant_id FROM tenants WHERE restaurant_slug = $1',
      [restaurantSlug]
    );

    if (existingTenant.rows.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'Restaurant slug already exists'
      });
    }

    // Insert tenant record into database
    const result = await pool.query(
      `INSERT INTO tenants (tenant_id, name, owner_email, restaurant_slug, created_at) 
       VALUES ($1, $2, $3, $4, NOW()) 
       RETURNING tenant_id`,
      [tenantId, name, ownerEmail, restaurantSlug]
    );

    console.log(`✅ New tenant created: ${name} (${tenantId})`);

    res.status(201).json({
      success: true,
      tenantId: result.rows[0].tenant_id
    });

  } catch (error) {
    console.error('❌ Error creating tenant:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * POST /api/tenants/deploy
 * Initiates deployment process for a tenant
 * 
 * Body: { tenantId }
 * Returns: { success: true, message: "deployer started" }
 * 
 * TODO: Replace deployTenant() stub with actual Google Drive/Apps Script deployment
 */
app.post('/api/tenants/deploy', async (req, res) => {
  try {
    const { tenantId } = req.body;

    // Input validation
    if (!tenantId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: tenantId'
      });
    }

    // Validate tenant exists
    const tenant = await pool.query(
      'SELECT tenant_id, name, restaurant_slug FROM tenants WHERE tenant_id = $1',
      [tenantId]
    );

    if (tenant.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // TODO: Replace this stub with actual deployment logic
    // This is where you'll integrate with Google Drive API and Apps Script API
    const deploymentResult = await deployTenant(tenantId);

    console.log(`🚀 Deployment initiated for tenant: ${tenant.rows[0].name} (${tenantId})`);

    res.json({
      success: true,
      message: "deployer started",
      tenantId,
      deploymentResult
    });

  } catch (error) {
    console.error('❌ Error deploying tenant:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/qr?tenantSlug=<slug>&table=<number>
 * Generates QR code PNG for a specific table
 * 
 * Query params: tenantSlug, table
 * Returns: PNG image binary
 */
app.get('/api/qr', async (req, res) => {
  try {
    const { tenantSlug, table } = req.query;

    // Input validation
    if (!tenantSlug || !table) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: tenantSlug, table'
      });
    }

    // Validate table number
    const tableNumber = parseInt(table);
    if (isNaN(tableNumber) || tableNumber < 1) {
      return res.status(400).json({
        success: false,
        error: 'Table must be a positive number'
      });
    }

    // Validate tenant exists (DB or file storage)
    let tenantFound = null;
    if (dbAvailable) {
      const tenant = await pool.query('SELECT restaurant_slug FROM tenants WHERE restaurant_slug = $1', [tenantSlug]);
      if (tenant.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Restaurant not found' });
      }
      tenantFound = tenant.rows[0];
    } else {
      const restaurants = readRestaurantsFromFile();
      const found = restaurants.find(r => r.slug === tenantSlug);
      if (!found) {
        return res.status(404).json({ success: false, error: 'Restaurant not found' });
      }
      tenantFound = { restaurant_slug: found.slug };
    }

    // Generate QR code URL
    const qrUrl = `${HOST_BASE_URL}/redirect/${tenantSlug}/${tableNumber}`;

    // Generate QR code PNG
    const qrCodeOptions = {
      type: 'png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      },
      width: 300
    };

  const qrCodeBuffer = await QRCode.toBuffer(qrUrl, qrCodeOptions);

    console.log(`📱 QR code generated for ${tenantSlug} table ${tableNumber}`);

    // Return PNG image
    res.set({
      'Content-Type': 'image/png',
      'Content-Length': qrCodeBuffer.length,
      'Cache-Control': 'public, max-age=3600' // Cache for 1 hour
    });

    res.send(qrCodeBuffer);

  } catch (error) {
    console.error('❌ Error generating QR code:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /redirect/:tenantSlug/:table
 * Redirects to the tenant's Apps Script webapp or fallback page
 * 
 * SEO and print-friendly for QR code usage
 * Supports both individual tenant Apps Scripts and shared Apps Script with tenant_id param
 */
app.get('/redirect/:tenantSlug/:table', async (req, res) => {
  try {
    const { tenantSlug, table } = req.params;

    // Validate table number
    const tableNumber = parseInt(table);
    if (isNaN(tableNumber) || tableNumber < 1) {
      return res.status(400).send(`
        <html>
          <head>
            <title>Invalid Table Number</title>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
          </head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1>❌ Invalid Table Number</h1>
            <p>Table number must be a positive number.</p>
          </body>
        </html>
      `);
    }

    // Look up tenant by slug (DB or file)
    let tenantData = null;
    if (dbAvailable) {
      const tenant = await pool.query('SELECT tenant_id, name, restaurant_slug, apps_script_url FROM tenants WHERE restaurant_slug = $1', [tenantSlug]);
      if (tenant.rows.length === 0) {
        return res.status(404).send(`
          <html>
            <head>
              <title>Restaurant Not Found</title>
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
              <h1>🍽️ Restaurant Not Found</h1>
              <p>The restaurant "${tenantSlug}" was not found.</p>
              <p><em>Please check the QR code or contact the restaurant.</em></p>
            </body>
          </html>
        `);
      }
      tenantData = tenant.rows[0];
    } else {
      const restaurants = readRestaurantsFromFile();
      const found = restaurants.find(r => r.slug === tenantSlug);
      if (!found) {
        return res.status(404).send(`
          <html>
            <head>
              <title>Restaurant Not Found (file)</title>
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
              <h1>🍽️ Restaurant Not Found</h1>
              <p>The restaurant "${tenantSlug}" was not found.</p>
              <p><em>Please check the QR code or contact the restaurant.</em></p>
            </body>
          </html>
        `);
      }
      tenantData = {
        tenant_id: found.id,
        name: found.restaurantName,
        restaurant_slug: found.slug,
        apps_script_url: found.appsScriptUrl || null
      };
    }

    // Check if tenant has a dedicated Apps Script URL
    if (tenantData.apps_script_url) {
      // Redirect to tenant's dedicated Apps Script with query parameters
      const redirectUrl = `${tenantData.apps_script_url}?table=${tableNumber}&tenantSlug=${tenantSlug}`;
      
      console.log(`🔄 Redirecting ${tenantSlug} table ${tableNumber} to: ${redirectUrl}`);
      
      // HTTP 302 redirect for SEO and QR code compatibility
      res.redirect(302, redirectUrl);
      return;
    }

    // Fallback: Redirect to shared host path (for shared Apps Script or not-yet-deployed tenants)
    const fallbackUrl = `${HOST_BASE_URL}/tenant/${tenantSlug}/?table=${tableNumber}`;
    
    console.log(`🔄 Fallback redirect for ${tenantSlug} table ${tableNumber} to: ${fallbackUrl}`);
    
    // TODO: If using shared Apps Script with tenant_id param, change redirect to:
    // const sharedAppsScriptUrl = process.env.SHARED_APPS_SCRIPT_URL || 'https://script.google.com/macros/s/SHARED_SCRIPT_ID/exec';
    // const redirectUrl = `${sharedAppsScriptUrl}?tenant_id=${tenantData.tenant_id}&table=${tableNumber}`;
    // res.redirect(302, redirectUrl);
    
    res.redirect(302, fallbackUrl);

  } catch (error) {
    console.error('❌ Error in redirect:', error);
    res.status(500).send(`
      <html>
        <head>
          <title>Server Error</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
          <h1>⚠️ Server Error</h1>
          <p>We're experiencing technical difficulties. Please try again later.</p>
        </body>
      </html>
    `);
  }
});

/**
 * Placeholder deployment function
 * 
 * TODO: Implement actual Google Drive/Apps Script deployment
 * This should:
 * 1. Create Google Spreadsheet from template
 * 2. Deploy Google Apps Script
 * 3. Update tenant record with sheet_id and apps_script_url
 */
async function deployTenant(tenantId) {
  // This is a placeholder implementation
  // TODO: Replace with actual Google APIs integration
  
  console.log(`🔄 Starting deployment for tenant: ${tenantId}`);
  
  // Simulate deployment process
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // TODO: Implement actual deployment logic:
  // 1. Copy template spreadsheet using Google Drive API
  // 2. Create Apps Script project using Google Apps Script API
  // 3. Deploy the script as a web app
  // 4. Update tenant record with new URLs
  
  return {
    success: true,
    message: "deployer started",
    // TODO: Add actual deployment results
    sheetId: null,
    appsScriptUrl: null
  };
}

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('❌ Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

// Database connection test (non-fatal)
async function testDatabaseConnection() {
  if (!pool) {
    console.log('⚠️  DATABASE_URL not provided - using file-based storage fallback');
    dbAvailable = false;
    ensureDataFile();
    return;
  }

  try {
    const client = await pool.connect();
    console.log('✅ Database connected successfully');
    client.release();
    dbAvailable = true;
  } catch (error) {
    console.error('❌ Database connection failed (falling back to file storage):', error.message);
    dbAvailable = false;
    ensureDataFile();
  }
}

// Start server
async function startServer() {
  try {
    // Test database connection
    await testDatabaseConnection();
    
    // Start Express server
    app.listen(PORT, () => {
      console.log(`🚀 QR Restaurant Host server running on port ${PORT}`);
      console.log(`📱 Health check: http://localhost:${PORT}/health`);
      console.log(`🔗 API base: http://localhost:${PORT}/api`);
      console.log(`🌐 HOST_BASE_URL: ${HOST_BASE_URL}`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down server...');
  await pool.end();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Shutting down server...');
  await pool.end();
  process.exit(0);
});

// Start the server
startServer();

module.exports = app;