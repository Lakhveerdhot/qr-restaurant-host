const { useState, useEffect } = React;

// Server API utilities
const api = {
  getRestaurants: async () => {
    const resp = await fetch('/api/restaurants');
    if (!resp.ok) {
      const error = await resp.json().catch(() => ({}));
      throw new Error(error.error || 'Failed to fetch restaurants');
    }
    const data = await resp.json();
    return Array.isArray(data) ? data : [];
  },
  
  createRestaurant: async (restaurantData) => {
    const resp = await fetch('/api/restaurants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(restaurantData)
    });
    const result = await resp.json();
    if (!resp.ok) {
      throw new Error(result.error || 'Failed to create restaurant');
    }
    return result.data || result;
  },
  
  getRestaurant: async (id) => {
    const resp = await fetch(`/api/restaurants/${id}`);
    if (!resp.ok) {
      const error = await resp.json().catch(() => ({}));
      throw new Error(error.error || 'Failed to fetch restaurant');
    }
    const result = await resp.json();
    return result.data || result;
  }
};

// Main App Component
function App() {
  const [currentView, setCurrentView] = useState('platform');
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');

  // Restaurant registration form
  const [formData, setFormData] = useState({
    restaurantName: '',
    ownerName: '',
    ownerEmail: '',
    phone: '',
    address: '',
    cuisine: '',
    slug: ''
  });

  // Customer view state
  const [customerView, setCustomerView] = useState({
    restaurant: null,
    table: 1,
    menu: [],
    cart: [],
    orders: []
  });

  useEffect(() => {
    const fetchRestaurants = async () => {
      try {
        const data = await api.getRestaurants();
        setRestaurants(data);
      } catch (err) {
        setError('Failed to load restaurants. Please try again later.');
      }
    };

    fetchRestaurants();
  }, []);

  // Auto-generate slug from restaurant name
  const handleRestaurantNameChange = (e) => {
    const name = e.target.value;
    const slug = name
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
    
    setFormData(prev => ({
      ...prev,
      restaurantName: name,
      slug: slug
    }));
  };

  const validateForm = () => {
    const { restaurantName, ownerName, ownerEmail, phone } = formData;
    
    if (!restaurantName.trim()) {
      setError('Restaurant name is required');
      return false;
    }
    
    if (!ownerName.trim()) {
      setError('Owner name is required');
      return false;
    }
    
    if (!ownerEmail.trim()) {
      setError('Owner email is required');
      return false;
    }
    
    if (!/^\S+@\S+\.\S+$/.test(ownerEmail)) {
      setError('Please enter a valid email address');
      return false;
    }
    
    if (!phone.trim()) {
      setError('Phone number is required');
      return false;
    }
    
    setError('');
    return true;
  };

  // Register new restaurant
  const handleRestaurantRegistration = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (!validateForm()) return;
    
    try {
      setLoading(true);
      
      // Create restaurant data
      const restaurantData = {
        restaurantName: formData.restaurantName,
        ownerName: formData.ownerName,
        ownerEmail: formData.ownerEmail,
        phone: formData.phone,
        address: formData.address,
        cuisine: formData.cuisine,
        slug: formData.slug,
        status: 'active',
        menu: [
          { id: 1, name: 'Chicken Biryani', description: 'Fragrant basmati rice with tender chicken', price: 250, category: 'Main Course', available: true },
          { id: 2, name: 'Butter Chicken', description: 'Creamy tomato curry with tender chicken', price: 280, category: 'Main Course', available: true },
          { id: 3, name: 'Dal Makhani', description: 'Creamy black lentils', price: 180, category: 'Main Course', available: true },
          { id: 4, name: 'Naan Bread', description: 'Fresh baked bread', price: 30, category: 'Bread', available: true },
          { id: 5, name: 'Raita', description: 'Yogurt with cucumber and spices', price: 50, category: 'Side Dish', available: true },
          { id: 6, name: 'Gulab Jamun', description: 'Sweet milk dumplings in syrup', price: 80, category: 'Dessert', available: true }
        ],
        settings: {
          theme: 'default',
          currency: 'INR',
          taxRate: 18,
          serviceCharge: 10
        }
      };

      // Create restaurant using API
      const newRestaurant = await api.createRestaurant(restaurantData);

      // Refresh the restaurants list
      const updatedRestaurants = await api.getRestaurants();
      setRestaurants(updatedRestaurants);
      
      // Set the newly created restaurant
      setSelectedRestaurant(newRestaurant);
      setSuccess(`Restaurant "${formData.restaurantName}" registered successfully!`);
      
      // Clear form
      setFormData({ 
        restaurantName: '', 
        ownerName: '', 
        ownerEmail: '', 
        phone: '', 
        address: '', 
        cuisine: '', 
        slug: '' 
      });
      
      // Generate QR for convenience
      setTimeout(() => {
        handleQRPreview(newRestaurant, 1);
      }, 1000);
      
    } catch (err) {
      console.error('Error registering restaurant:', err);
      setError('Failed to register restaurant: ' + (err.message || 'Unknown error occurred'));
    } finally {
      setLoading(false);
    }
  };

  const generateQRCode = (restaurant, table) => {
    const qrData = {
      restaurantId: restaurant.id,
      restaurantName: restaurant.restaurantName,
      table: table,
      timestamp: new Date().toISOString()
    };
    
    return new Promise((resolve) => {
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(JSON.stringify(qrData))}`;
      resolve(qrUrl);
    });
  };

  const handleQRPreview = async (restaurant, table = 1) => {
    setLoading(true);
    setError('');
    
    try {
      const qrUrl = await generateQRCode(restaurant, table);
      setQrCodeUrl(qrUrl);
      setSelectedRestaurant(restaurant);
    } catch (err) {
      setError('Failed to generate QR code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Switch to customer view
  const switchToCustomerView = (restaurant, table = 1) => {
    setSelectedRestaurant(restaurant);
    setCustomerView(prev => ({
      ...prev,
      restaurant: restaurant,
      table: table,
      menu: restaurant.menu || [],
      cart: []
    }));
    setCurrentView('customer');
  };

  // Switch to restaurant owner dashboard
  const switchToOwnerDashboard = (restaurant) => {
    setSelectedRestaurant(restaurant);
    setCurrentView('owner-dashboard');
  };

  // Add item to cart
  const addToCart = (item) => {
    setCustomerView(prev => ({
      ...prev,
      cart: [...prev.cart, { ...item, quantity: 1 }]
    }));
  };

  // Update cart item quantity
  const updateCartItem = (itemId, quantity) => {
    setCustomerView(prev => ({
      ...prev,
      cart: prev.cart
        .map(item => item.id === itemId ? { ...item, quantity } : item)
        .filter(item => item.quantity > 0)
    }));
  };

  // Remove item from cart
  const removeFromCart = (itemId) => {
    setCustomerView(prev => ({
      ...prev,
      cart: prev.cart.filter(item => item.id !== itemId)
    }));
  };

  // Submit order
  const submitOrder = async () => {
    if (customerView.cart.length === 0) return;
    
    try {
      const order = {
        restaurantId: customerView.restaurant.id,
        table: customerView.table,
        items: customerView.cart,
        status: 'pending',
        total: customerView.cart.reduce((sum, item) => sum + (item.price * item.quantity), 0)
      };
      
      // Save order via API
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order)
      });
      
      if (!response.ok) {
        throw new Error('Failed to place order');
      }
      
      // Clear cart
      setCustomerView(prev => ({
        ...prev,
        cart: []
      }));
      
      // Show success message
      setSuccess('Order placed successfully! Your food will be served soon.');
      
      // Return to restaurant view after 3 seconds
      setTimeout(() => {
        setCurrentView('restaurant');
        setSuccess('');
      }, 3000);
    } catch (error) {
      console.error('Error placing order:', error);
      setError('Failed to place order. Please try again.');
    }
  };

  // Render loading state
  if (loading) {
    return (
      <div className="app loading">
        <div className="spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  // Owner Dashboard View
  if (currentView === 'owner-dashboard') {
    const restaurantOrders = []; // Will be populated from API
    const todayOrders = restaurantOrders.filter(
      order => new Date(order.createdAt).toDateString() === new Date().toDateString()
    );
    const totalRevenue = restaurantOrders.reduce((sum, order) => sum + order.total, 0);
    const todayRevenue = todayOrders.reduce((sum, order) => sum + order.total, 0);

    return (
      <div className="app">
        <header className="header">
          <h1>🍽️ {selectedRestaurant?.restaurantName} - Owner Dashboard</h1>
          <p>Manage your restaurant's digital menu and orders</p>
          <button 
            className="btn btn-secondary"
            onClick={() => setCurrentView('platform')}
          >
            ← Back to Platform
          </button>
        </header>

        <main className="main">
          {/* Restaurant Stats */}
          <section className="section">
            <h2>Restaurant Statistics</h2>
            <div className="stats-grid">
              <div className="stat-card">
                <h3>Total Orders</h3>
                <p className="stat-number">{restaurantOrders.length}</p>
              </div>
              <div className="stat-card">
                <h3>Today's Orders</h3>
                <p className="stat-number">{todayOrders.length}</p>
              </div>
              <div className="stat-card">
                <h3>Total Revenue</h3>
                <p className="stat-number">₹{totalRevenue.toFixed(2)}</p>
              </div>
              <div className="stat-card">
                <h3>Today's Revenue</h3>
                <p className="stat-number">₹{todayRevenue.toFixed(2)}</p>
              </div>
            </div>
          </section>

          {/* Recent Orders */}
          <section className="section">
            <h2>Recent Orders</h2>
            {restaurantOrders.length > 0 ? (
              <div className="orders-table">
                <table>
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Table</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Status</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {restaurantOrders.slice(0, 5).map(order => (
                      <tr key={order.id}>
                        <td>#{order.id.slice(-6)}</td>
                        <td>{order.table}</td>
                        <td>{order.items.length} items</td>
                        <td>₹{order.total.toFixed(2)}</td>
                        <td>
                          <span className={`status-badge status-${order.status}`}>
                            {order.status}
                          </span>
                        </td>
                        <td>{new Date(order.createdAt).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No orders yet.</p>
            )}
          </section>

          {/* Menu Management */}
          <section className="section">
            <h2>Menu Management</h2>
            <div className="menu-items">
              {selectedRestaurant?.menu?.map(item => (
                <div key={item.id} className="menu-item">
                  <div className="menu-item-details">
                    <h3>{item.name}</h3>
                    <p className="description">{item.description}</p>
                    <p className="price">₹{item.price.toFixed(2)}</p>
                    <span className={`availability ${item.available ? 'available' : 'unavailable'}`}>
                      {item.available ? 'Available' : 'Unavailable'}
                    </span>
                  </div>
                  <div className="menu-item-actions">
                    <button className="btn btn-sm btn-edit">Edit</button>
                    <button className="btn btn-sm btn-delete">Delete</button>
                  </div>
                </div>
              ))}
              <button className="btn btn-primary">+ Add Menu Item</button>
            </div>
          </section>

          {/* Restaurant Settings */}
          <section className="section">
            <h2>Restaurant Settings</h2>
            <div className="settings-grid">
              <div className="setting-item">
                <label>Restaurant Name</label>
                <input 
                  type="text" 
                  value={selectedRestaurant?.restaurantName || ''} 
                  onChange={(e) => setSelectedRestaurant({
                    ...selectedRestaurant,
                    restaurantName: e.target.value
                  })} 
                />
              </div>
              <div className="setting-item">
                <label>Contact Email</label>
                <input 
                  type="email" 
                  value={selectedRestaurant?.ownerEmail || ''} 
                  onChange={(e) => setSelectedRestaurant({
                    ...selectedRestaurant,
                    ownerEmail: e.target.value
                  })} 
                />
              </div>
              <div className="setting-item">
                <label>Phone Number</label>
                <input 
                  type="tel" 
                  value={selectedRestaurant?.phone || ''} 
                  onChange={(e) => setSelectedRestaurant({
                    ...selectedRestaurant,
                    phone: e.target.value
                  })} 
                />
              </div>
              <div className="setting-item">
                <label>Address</label>
                <textarea 
                  value={selectedRestaurant?.address || ''} 
                  onChange={(e) => setSelectedRestaurant({
                    ...selectedRestaurant,
                    address: e.target.value
                  })} 
                />
              </div>
              <div className="setting-item">
                <label>Cuisine Type</label>
                <input 
                  type="text" 
                  value={selectedRestaurant?.cuisine || ''} 
                  onChange={(e) => setSelectedRestaurant({
                    ...selectedRestaurant,
                    cuisine: e.target.value
                  })} 
                />
              </div>
              <div className="setting-item">
                <label>Restaurant Slug (URL)</label>
                <div className="input-group">
                  <span className="input-prefix">{window.location.origin}/</span>
                  <input 
                    type="text" 
                    value={selectedRestaurant?.slug || ''} 
                    onChange={(e) => setSelectedRestaurant({
                      ...selectedRestaurant,
                      slug: e.target.value
                          .toLowerCase()
                          .replace(/\s+/g, '-')
                          .replace(/[^a-z0-9-]/g, '')
                    })} 
                  />
                </div>
              </div>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary">Save Changes</button>
            </div>
          </section>

          {/* QR Code Section */}
          <section className="section">
            <h2>Your QR Code</h2>
            <p>Display this QR code at your restaurant for customers to view the digital menu.</p>
            <div className="qr-code-container">
              {qrCodeUrl ? (
                <img src={qrCodeUrl} alt="Restaurant QR Code" className="qr-code" />
              ) : (
                <div className="qr-placeholder">
                  <p>Generate a QR code to display your digital menu</p>
                  <button 
                    className="btn btn-primary"
                    onClick={() => handleQRPreview(selectedRestaurant, 1)}
                  >
                    Generate QR Code
                  </button>
                </div>
              )}
            </div>
            <div className="qr-actions">
              <button 
                className="btn btn-secondary"
                onClick={() => handleQRPreview(selectedRestaurant, 1)}
                disabled={!selectedRestaurant}
              >
                Regenerate QR Code
              </button>
              <button 
                className="btn btn-secondary"
                disabled={!qrCodeUrl}
                onClick={() => {
                  // Download QR code
                  const link = document.createElement('a');
                  link.href = qrCodeUrl;
                  link.download = `qr-${selectedRestaurant?.slug || 'menu'}.png`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                }}
              >
                Download QR Code
              </button>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // Platform Dashboard View
  if (currentView === 'platform') {
    return (
      <div className="app">
        <header className="header">
          <h1>🍽️ QR Restaurant Host</h1>
          <p>Multi-Tenant Restaurant Management System</p>
          <p>No separate coding required - Instant QR codes for all restaurants!</p>
        </header>

        <main className="main">
          {/* Restaurant Registration */}
          <section className="section">
            <h2>Register New Restaurant</h2>
            <form onSubmit={handleRestaurantRegistration} className="form">
              <div className="form-group">
                <label>Restaurant Name *</label>
                <input
                  type="text"
                  value={formData.restaurantName}
                  onChange={handleRestaurantNameChange}
                  placeholder="e.g., Spice Garden"
                  required
                />
              </div>

              <div className="form-group">
                <label>Owner Name *</label>
                <input
                  type="text"
                  value={formData.ownerName}
                  onChange={(e) => setFormData({...formData, ownerName: e.target.value})}
                  placeholder="Your full name"
                  required
                />
              </div>

              <div className="form-group">
                <label>Owner Email *</label>
                <input
                  type="email"
                  value={formData.ownerEmail}
                  onChange={(e) => setFormData({...formData, ownerEmail: e.target.value})}
                  placeholder="your@email.com"
                  required
                />
              </div>

              <div className="form-group">
                <label>Phone Number *</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  placeholder="+91 98765 43210"
                  required
                />
              </div>

              <div className="form-group">
                <label>Restaurant Address</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({...formData, address: e.target.value})}
                  placeholder="Full address of your restaurant"
                />
              </div>

              <div className="form-group">
                <label>Cuisine Type</label>
                <input
                  type="text"
                  value={formData.cuisine}
                  onChange={(e) => setFormData({...formData, cuisine: e.target.value})}
                  placeholder="e.g., North Indian, Chinese, Italian"
                />
              </div>

              <div className="form-group">
                <label>Restaurant URL</label>
                <div className="input-group">
                  <span className="input-prefix">{window.location.origin}/</span>
                  <input
                    type="text"
                    value={formData.slug}
                    onChange={(e) => setFormData({
                      ...formData,
                      slug: e.target.value
                        .toLowerCase()
                        .replace(/\s+/g, '-')
                        .replace(/[^a-z0-9-]/g, '')
                    })}
                    placeholder="your-restaurant-name"
                  />
                </div>
                <p className="input-hint">This will be your restaurant's unique URL</p>
              </div>

              {error && <div className="error-message">❌ {error}</div>}
              {success && <div className="success-message">✅ {success}</div>}

              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Registering...' : 'Register Restaurant'}
                </button>
              </div>
            </form>
          </section>

          {/* List of Registered Restaurants */}
          {restaurants.length > 0 && (
            <section className="section">
              <h2>Registered Restaurants ({restaurants.length})</h2>
              <div className="restaurants-grid">
                {restaurants.map(restaurant => (
                  <div key={restaurant.id} className="restaurant-card">
                    <div className="restaurant-info">
                      <h3>{restaurant.restaurantName}</h3>
                      <p className="cuisine">{restaurant.cuisine}</p>
                      <p className="owner">👤 {restaurant.ownerName}</p>
                      <p className="contact">📧 {restaurant.ownerEmail}</p>
                      <p className="contact">📞 {restaurant.phone}</p>
                      {restaurant.address && (
                        <p className="address">📍 {restaurant.address}</p>
                      )}
                    </div>
                    <div className="restaurant-actions">
                      <button 
                        className="btn btn-sm btn-primary"
                        onClick={() => switchToCustomerView(restaurant, 1)}
                      >
                        View Menu
                      </button>
                      <button 
                        className="btn btn-sm btn-secondary"
                        onClick={() => switchToOwnerDashboard(restaurant)}
                      >
                        Manage
                      </button>
                      <button 
                        className="btn btn-sm btn-outline"
                        onClick={() => handleQRPreview(restaurant, 1)}
                      >
                        Get QR Code
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* QR Code Preview Modal */}
          {qrCodeUrl && selectedRestaurant && (
            <div className="modal-overlay" onClick={() => setQrCodeUrl('')}>
              <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                  <h3>QR Code for {selectedRestaurant.restaurantName}</h3>
                  <button 
                    className="btn-close"
                    onClick={() => setQrCodeUrl('')}
                  >
                    &times;
                  </button>
                </div>
                <div className="modal-body">
                  <img src={qrCodeUrl} alt="Restaurant QR Code" className="qr-code-large" />
                  <p className="text-center">
                    Scan this QR code to view the digital menu
                  </p>
                  <div className="qr-actions">
                    <button 
                      className="btn btn-primary"
                      onClick={() => {
                        const link = document.createElement('a');
                        link.href = qrCodeUrl;
                        link.download = `qr-${selectedRestaurant.slug || 'menu'}.png`;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                      }}
                    >
                      Download QR Code
                    </button>
                    <button 
                      className="btn btn-secondary"
                      onClick={() => setQrCodeUrl('')}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        <footer className="footer">
          <p>QR Restaurant Host - Multi-Tenant Restaurant Management</p>
          <p>No separate coding required - Instant QR codes for all restaurants!</p>
          <p>© {new Date().getFullYear()} All Rights Reserved</p>
        </footer>
      </div>
    );
  }

  // Customer View (Digital Menu)
  return (
    <div className="app">
      <header className="header">
        <div className="restaurant-header">
          <h1>{customerView.restaurant?.restaurantName || 'Restaurant Menu'}</h1>
          {customerView.restaurant?.address && (
            <p className="restaurant-address">📍 {customerView.restaurant.address}</p>
          )}
          <p className="table-number">Table #{customerView.table}</p>
          <button 
            className="btn btn-secondary btn-sm"
            onClick={() => setCurrentView('restaurant')}
          >
            ← Back to Restaurants
          </button>
        </div>
      </header>

      <main className="main">
        {/* Menu Categories */}
        <section className="menu-section">
          <h2>Our Menu</h2>
          
          {['All', ...new Set(customerView.menu?.map(item => item.category))].map(category => (
            <div key={category} className="menu-category">
              <h3>{category}</h3>
              <div className="menu-items-grid">
                {customerView.menu
                  .filter(item => category === 'All' || item.category === category)
                  .filter(item => item.available)
                  .map(item => (
                    <div key={item.id} className="menu-item">
                      <div className="menu-item-details">
                        <h4>{item.name}</h4>
                        <p className="description">{item.description}</p>
                        <p className="price">₹{item.price.toFixed(2)}</p>
                      </div>
                      <button 
                        className="btn btn-primary btn-sm"
                        onClick={() => addToCart(item)}
                      >
                        Add to Cart
                      </button>
                    </div>
                  ))
                }
              </div>
            </div>
          ))}
        </section>

        {/* Cart Sidebar */}
        <div className={`cart-sidebar ${customerView.cart.length > 0 ? 'open' : ''}`}>
          <div className="cart-header">
            <h3>Your Order</h3>
            <p>Table #{customerView.table}</p>
          </div>
          
          <div className="cart-items">
            {customerView.cart.length === 0 ? (
              <p className="empty-cart">Your cart is empty</p>
            ) : (
              <>
                {customerView.cart.map(item => (
                  <div key={item.id} className="cart-item">
                    <div className="item-details">
                      <h4>{item.name}</h4>
                      <p>₹{item.price.toFixed(2)} × {item.quantity}</p>
                    </div>
                    <div className="item-actions">
                      <button 
                        className="btn-quantity"
                        onClick={() => updateCartItem(item.id, item.quantity - 1)}
                      >
                        -
                      </button>
                      <span>{item.quantity}</span>
                      <button 
                        className="btn-quantity"
                        onClick={() => updateCartItem(item.id, item.quantity + 1)}
                      >
                        +
                      </button>
                      <button 
                        className="btn-remove"
                        onClick={() => removeFromCart(item.id)}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
                
                <div className="cart-total">
                  <p>Subtotal: ₹{customerView.cart.reduce((sum, item) => 
                    sum + (item.price * item.quantity), 0).toFixed(2)}
                  </p>
                  <p>Tax (18%): ₹{(customerView.cart.reduce((sum, item) => 
                    sum + (item.price * item.quantity), 0) * 0.18).toFixed(2)}
                  </p>
                  <p className="total">Total: ₹{(customerView.cart.reduce((sum, item) => 
                    sum + (item.price * item.quantity), 0) * 1.18).toFixed(2)}
                  </p>
                </div>
                
                <button 
                  className="btn btn-primary btn-block"
                  onClick={submitOrder}
                  disabled={customerView.cart.length === 0}
                >
                  Place Order
                </button>
              </>
            )}
          </div>
        </div>
      </main>

      {/* Success Message */}
      {success && (
        <div className="success-toast">
          <div className="success-message">
            <span className="success-icon">✓</span>
            <p>{success}</p>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="error-toast">
          <div className="error-message">
            <span className="error-icon">!</span>
            <p>{error}</p>
            <button 
              className="btn-close"
              onClick={() => setError('')}
            >
              &times;
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Render the app
ReactDOM.render(<App />, document.getElementById('root'));