const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', '..', '..', 'data');
const RESTAURANTS_FILE = path.join(DATA_DIR, 'restaurants.json');

// Ensure data directory exists
function ensureDataFile() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(RESTAURANTS_FILE)) {
      fs.writeFileSync(RESTAURANTS_FILE, JSON.stringify([]), 'utf8');
    }
    return true;
  } catch (err) {
    console.error('❌ Error ensuring data file:', err);
    return false;
  }
}

// Read restaurants from file
function readRestaurants() {
  ensureDataFile();
  try {
    const data = fs.readFileSync(RESTAURANTS_FILE, 'utf8');
    return JSON.parse(data || '[]');
  } catch (err) {
    console.error('❌ Error reading restaurants:', err);
    return [];
  }
}

// Write restaurants to file
function writeRestaurants(restaurants) {
  ensureDataFile();
  try {
    fs.writeFileSync(RESTAURANTS_FILE, JSON.stringify(restaurants, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('❌ Error writing restaurants:', err);
    return false;
  }
}

// GET /api/restaurants
router.get('/restaurants', (req, res) => {
  try {
    const restaurants = readRestaurants();
    res.json(restaurants);
  } catch (error) {
    console.error('Error getting restaurants:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch restaurants' });
  }
});

// POST /api/restaurants
router.post('/restaurants', (req, res) => {
  try {
    const newRestaurant = {
      id: Date.now().toString(),
      ...req.body,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const restaurants = readRestaurants();
    restaurants.push(newRestaurant);
    
    if (writeRestaurants(restaurants)) {
      res.status(201).json({ success: true, data: newRestaurant });
    } else {
      throw new Error('Failed to save restaurant');
    }
  } catch (error) {
    console.error('Error creating restaurant:', error);
    res.status(500).json({ success: false, error: 'Failed to create restaurant' });
  }
});

// GET /api/restaurants/:id
router.get('/restaurants/:id', (req, res) => {
  try {
    const restaurants = readRestaurants();
    const restaurant = restaurants.find(r => r.id === req.params.id);
    
    if (restaurant) {
      res.json({ success: true, data: restaurant });
    } else {
      res.status(404).json({ success: false, error: 'Restaurant not found' });
    }
  } catch (error) {
    console.error('Error getting restaurant:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch restaurant' });
  }
});

module.exports = router;
