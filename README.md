# QR Restaurant Host 🍽️

A complete solution for creating QR code-based digital menus for restaurants. This system allows restaurant owners to deploy individual Google Apps Script backends for each restaurant, providing a scalable multi-tenant architecture.

## 🚀 Features

- **Multi-tenant Architecture**: Each restaurant gets its own isolated Google Apps Script backend
- **Easy Deployment**: One-click deployment of new restaurant instances
- **QR Code Generation**: Automatic QR code generation for tables
- **Google Sheets Integration**: Menu data stored in Google Sheets
- **Modern Web Interface**: Clean, responsive owner portal
- **Scalable Design**: Built to handle hundreds of restaurants

## 📁 Project Structure

```
qr-restaurant-host/
├── src/
│   ├── server/
│   │   └── index.js              # Express server with API endpoints
│   └── frontend/
│       ├── index.html            # Owner portal interface
│       ├── app.js                # Frontend JavaScript
│       └── styles.css             # Styling
├── scripts/
│   └── deployTenant.js           # Tenant deployment script
├── templates/
│   └── apps-script/
│       └── GOOGLE_APPS_SCRIPT_BACKEND.js  # Apps Script template
├── sql/
│   └── create_tenants_table.sql  # Database schema
├── env.example                   # Environment configuration template
└── README.md                     # This file
```

## 🛠️ Setup Instructions

### Prerequisites

- Node.js 16+ and npm
- PostgreSQL database
- Google Cloud Platform account
- Google Apps Script API enabled

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd qr-restaurant-host
npm install
```

### 2. Database Setup

1. Create a PostgreSQL database:
```sql
CREATE DATABASE qr_restaurant_host;
```

2. Run the SQL schema:
```bash
psql -d qr_restaurant_host -f sql/create_tenants_table.sql
```

### 3. Google Cloud Setup

1. **Create a Google Cloud Project**:
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select existing one
   - Enable the following APIs:
     - Google Sheets API
     - Google Apps Script API
     - Google Drive API

2. **Create Service Account**:
   - Go to IAM & Admin > Service Accounts
   - Create a new service account
   - Download the JSON credentials file
   - Grant the service account these roles:
     - Editor (for creating spreadsheets)
     - Apps Script Developer (for deploying scripts)

3. **Create Template Spreadsheet**:
   - Create a new Google Spreadsheet
   - Add sheets named: "Menu", "Orders", "Settings"
   - In the Menu sheet, add headers: Name, Description, Price, Category
   - Add some sample menu items
   - Copy the spreadsheet ID from the URL

### 4. Environment Configuration

1. Copy the environment template:
```bash
cp env.example .env
```

2. Fill in your configuration in `.env`:
```env
# Database
DATABASE_URL=postgresql://username:password@localhost:5432/qr_restaurant_host

# Google Credentials (paste your service account JSON here)
GOOGLE_CREDENTIALS={"type":"service_account",...}

# Template Spreadsheet ID
TEMPLATE_SPREADSHEET_ID=your-template-spreadsheet-id

# Security
JWT_SECRET=your-super-secret-jwt-key
SESSION_SECRET=your-super-secret-session-key
```

### 5. Install Additional Dependencies

```bash
npm install express cors dotenv googleapis
```

## 🚀 Running the Application

### Development Mode

```bash
npm start
```

The application will be available at:
- **Frontend**: http://localhost:3000
- **API**: http://localhost:3000/api

### Production Deployment

1. **Set up a production database**
2. **Configure environment variables**
3. **Use a process manager like PM2**:
```bash
npm install -g pm2
pm2 start src/server/index.js --name qr-restaurant-host
```

## 📱 Using the System

### For Restaurant Owners

1. **Access the Owner Portal**:
   - Open http://localhost:3000
   - Click "Deploy New Restaurant"

2. **Deploy a Restaurant**:
   - Enter restaurant name and unique ID
   - Paste your Google service account credentials
   - Enter your template spreadsheet ID
   - Click "Deploy Restaurant"

3. **Generate QR Codes**:
   - Select your restaurant from the dropdown
   - Enter table number
   - Click "Generate QR Code"
   - Print or download the QR code

### For Customers

1. **Scan QR Code**: Customers scan the QR code at their table
2. **View Menu**: Digital menu loads from Google Sheets
3. **Place Orders**: Customers can place orders directly
4. **Order Management**: Orders are saved to Google Sheets

## 🔧 API Endpoints

### Server Endpoints

- `GET /api/tenants` - List all restaurants
- `POST /api/tenants/deploy` - Deploy new restaurant
- `GET /api/qr?tenantSlug=X&tableNumber=Y` - Generate QR code
- `GET /redirect/:tenantSlug/:table` - Redirect to restaurant's menu

### Google Apps Script Endpoints

Each deployed restaurant gets its own endpoints:
- `GET /exec?table=X` - Show menu for table X
- `POST /exec` - Submit order

## 🗄️ Database Schema

The system uses a PostgreSQL database with the following main table:

```sql
CREATE TABLE tenants (
    id SERIAL PRIMARY KEY,
    slug VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    google_spreadsheet_id VARCHAR(255),
    google_script_id VARCHAR(255),
    web_app_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    -- ... additional fields
);
```

## 🔐 Security Considerations

1. **Environment Variables**: Never commit `.env` files
2. **Google Credentials**: Store service account keys securely
3. **Database Security**: Use strong passwords and limit access
4. **HTTPS**: Use HTTPS in production
5. **Rate Limiting**: Implement rate limiting for API endpoints

## 🚀 Deployment Guide

### Google Cloud Deployment

1. **Set up Google Cloud Run**:
```bash
gcloud run deploy qr-restaurant-host \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated
```

2. **Configure Environment Variables**:
   - Set all required environment variables in Cloud Run
   - Use Google Secret Manager for sensitive data

### Database Deployment

1. **Use Google Cloud SQL**:
   - Create a PostgreSQL instance
   - Configure connection settings
   - Run the SQL schema

## 🧪 Testing

```bash
# Run the deployment script test
node scripts/deployTenant.js

# Test API endpoints
curl http://localhost:3000/api/tenants
```

## 📊 Monitoring

- **Logs**: Check application logs for errors
- **Database**: Monitor database performance
- **Google APIs**: Monitor API usage in Google Cloud Console
- **Analytics**: Track restaurant usage and orders

## 🔧 Troubleshooting

### Common Issues

1. **Google API Errors**:
   - Check service account permissions
   - Verify API quotas
   - Ensure credentials are valid

2. **Database Connection Issues**:
   - Verify database URL
   - Check network connectivity
   - Ensure database exists

3. **Deployment Failures**:
   - Check Google Apps Script permissions
   - Verify template spreadsheet access
   - Review error logs

### Debug Mode

Enable debug mode in `.env`:
```env
DEBUG_MODE=true
LOG_LEVEL=debug
```

## 📈 Scaling

- **Database**: Use connection pooling for high traffic
- **Google APIs**: Monitor quotas and implement caching
- **CDN**: Use a CDN for static assets
- **Load Balancing**: Use multiple server instances

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Check the troubleshooting section
- Review Google Apps Script documentation

## 🔄 Updates

To update the system:
1. Pull the latest changes
2. Run database migrations if any
3. Update dependencies: `npm update`
4. Restart the application

---

**Happy coding! 🚀**
