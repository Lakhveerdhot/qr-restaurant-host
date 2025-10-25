-- qr-restaurant-host: tenants table (minimal DDL)

CREATE TABLE IF NOT EXISTS tenants (
  tenant_id uuid PRIMARY KEY,
  tenant_slug text UNIQUE NOT NULL,
  name text NOT NULL,
  owner_email text NOT NULL,
  sheet_id text NULL,
  apps_script_url text NULL,
  created_at timestamptz DEFAULT now()
);
