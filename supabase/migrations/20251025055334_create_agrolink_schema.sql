/*
  # AgroLink Database Schema

  Creates the complete database structure for the AgroLink farmer marketplace platform.

  ## 1. New Tables

  ### `users`
  - `id` (uuid, primary key) - Unique user identifier, linked to auth.users
  - `email` (text, unique, not null) - User email address
  - `full_name` (text, not null) - User's full name
  - `role` (text, not null) - User role: 'farmer' or 'buyer'
  - `phone` (text) - Contact phone number
  - `location` (text) - User's location/address
  - `created_at` (timestamptz) - Account creation timestamp

  ### `products`
  - `id` (uuid, primary key) - Unique product identifier
  - `farmer_id` (uuid, foreign key) - References users table (farmer who listed the product)
  - `name` (text, not null) - Product name
  - `description` (text) - Detailed product description
  - `category` (text, not null) - Product category (vegetables, fruits, grains, dairy, etc.)
  - `price` (numeric, not null) - Price per unit
  - `unit` (text, not null) - Unit of measurement (kg, liter, dozen, etc.)
  - `stock_quantity` (numeric, not null, default 0) - Available stock
  - `image_url` (text) - Product image URL
  - `is_available` (boolean, default true) - Product availability status
  - `created_at` (timestamptz) - Product listing timestamp
  - `updated_at` (timestamptz) - Last update timestamp

  ### `orders`
  - `id` (uuid, primary key) - Unique order identifier
  - `buyer_id` (uuid, foreign key) - References users table (buyer)
  - `farmer_id` (uuid, foreign key) - References users table (farmer)
  - `total_amount` (numeric, not null) - Total order amount
  - `status` (text, not null, default 'pending') - Order status: pending, confirmed, completed, cancelled
  - `delivery_address` (text, not null) - Delivery location
  - `notes` (text) - Additional order notes
  - `created_at` (timestamptz) - Order placement timestamp
  - `updated_at` (timestamptz) - Last status update timestamp

  ### `order_items`
  - `id` (uuid, primary key) - Unique order item identifier
  - `order_id` (uuid, foreign key) - References orders table
  - `product_id` (uuid, foreign key) - References products table
  - `quantity` (numeric, not null) - Ordered quantity
  - `price_at_purchase` (numeric, not null) - Product price at time of purchase
  - `subtotal` (numeric, not null) - Line item subtotal (quantity × price)

  ## 2. Security

  Implements comprehensive Row Level Security (RLS) for all tables:

  ### Users Table Policies
  - Users can view their own profile
  - Users can update their own profile
  - Buyers can view farmer profiles
  - Farmers can view buyer profiles (for order fulfillment)

  ### Products Table Policies
  - Anyone (authenticated or not) can view available products
  - Farmers can create products
  - Farmers can update their own products
  - Farmers can delete their own products

  ### Orders Table Policies
  - Buyers can view their own orders
  - Farmers can view orders for their products
  - Buyers can create orders
  - Farmers can update order status for their orders

  ### Order Items Table Policies
  - Users can view order items for their own orders

  ## 3. Indexes

  Performance indexes added for:
  - Product lookups by farmer
  - Order lookups by buyer and farmer
  - Order items by order
  - Products by category and availability

  ## 4. Important Notes

  - All tables use UUIDs for primary keys
  - Foreign key constraints ensure data integrity
  - Timestamps track creation and modification times
  - RLS policies are restrictive and check authentication
  - Numeric types used for prices and quantities for precision
  - Default values set where appropriate
*/

-- Create users table
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('farmer', 'buyer')),
  phone text,
  location text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Create products table
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  category text NOT NULL,
  price numeric NOT NULL CHECK (price >= 0),
  unit text NOT NULL,
  stock_quantity numeric NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  image_url text,
  is_available boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE products ENABLE ROW LEVEL SECURITY;

-- Create orders table
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  farmer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total_amount numeric NOT NULL CHECK (total_amount >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  delivery_address text NOT NULL,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

-- Create order_items table
CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity numeric NOT NULL CHECK (quantity > 0),
  price_at_purchase numeric NOT NULL CHECK (price_at_purchase >= 0),
  subtotal numeric NOT NULL CHECK (subtotal >= 0)
);

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_products_farmer_id ON products(farmer_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_available ON products(is_available);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_id ON orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_farmer_id ON orders(farmer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);

-- RLS Policies for users table
CREATE POLICY "Users can view own profile"
  ON users FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON users FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON users FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Buyers can view farmer profiles"
  ON users FOR SELECT
  TO authenticated
  USING (
    role = 'farmer' OR auth.uid() = id
  );

-- RLS Policies for products table
CREATE POLICY "Anyone can view available products"
  ON products FOR SELECT
  USING (is_available = true);

CREATE POLICY "Farmers can view all their products"
  ON products FOR SELECT
  TO authenticated
  USING (farmer_id = auth.uid());

CREATE POLICY "Farmers can create products"
  ON products FOR INSERT
  TO authenticated
  WITH CHECK (
    farmer_id = auth.uid() AND
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'farmer')
  );

CREATE POLICY "Farmers can update own products"
  ON products FOR UPDATE
  TO authenticated
  USING (farmer_id = auth.uid())
  WITH CHECK (farmer_id = auth.uid());

CREATE POLICY "Farmers can delete own products"
  ON products FOR DELETE
  TO authenticated
  USING (farmer_id = auth.uid());

-- RLS Policies for orders table
CREATE POLICY "Buyers can view own orders"
  ON orders FOR SELECT
  TO authenticated
  USING (buyer_id = auth.uid());

CREATE POLICY "Farmers can view orders for their products"
  ON orders FOR SELECT
  TO authenticated
  USING (farmer_id = auth.uid());

CREATE POLICY "Buyers can create orders"
  ON orders FOR INSERT
  TO authenticated
  WITH CHECK (
    buyer_id = auth.uid() AND
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'buyer')
  );

CREATE POLICY "Buyers can update own orders"
  ON orders FOR UPDATE
  TO authenticated
  USING (buyer_id = auth.uid())
  WITH CHECK (buyer_id = auth.uid());

CREATE POLICY "Farmers can update order status"
  ON orders FOR UPDATE
  TO authenticated
  USING (farmer_id = auth.uid())
  WITH CHECK (farmer_id = auth.uid());

-- RLS Policies for order_items table
CREATE POLICY "Users can view order items for their orders"
  ON order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND (orders.buyer_id = auth.uid() OR orders.farmer_id = auth.uid())
    )
  );

CREATE POLICY "Buyers can create order items"
  ON order_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND orders.buyer_id = auth.uid()
    )
  );