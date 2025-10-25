import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, Product } from '../lib/supabase';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Modal } from '../components/Modal';
import { Input } from '../components/Input';
import { Select } from '../components/Select';
import { ShoppingCart, LogOut, Package, ShoppingBag, Plus, Minus, Trash2 } from 'lucide-react';

interface CartItem {
  product: Product;
  quantity: number;
}

interface BuyerMarketplaceProps {
  onNavigateToOrders: () => void;
}

export function BuyerMarketplace({ onNavigateToOrders }: BuyerMarketplaceProps) {
  const { user, signOut } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [checkoutData, setCheckoutData] = useState({
    delivery_address: user?.location || '',
    notes: '',
  });

  useEffect(() => {
    loadProducts();
  }, []);

  useEffect(() => {
    filterProducts();
  }, [products, searchQuery, categoryFilter]);

  const loadProducts = async () => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('is_available', true)
        .gt('stock_quantity', 0)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProducts(data || []);
    } catch (error) {
      console.error('Error loading products:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterProducts = () => {
    let filtered = products;

    if (searchQuery) {
      filtered = filtered.filter((p) =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.description?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    if (categoryFilter !== 'all') {
      filtered = filtered.filter((p) => p.category === categoryFilter);
    }

    setFilteredProducts(filtered);
  };

  const addToCart = (product: Product) => {
    const existingItem = cart.find((item) => item.product.id === product.id);

    if (existingItem) {
      setCart(
        cart.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: Math.min(item.quantity + 1, product.stock_quantity) }
            : item
        )
      );
    } else {
      setCart([...cart, { product, quantity: 1 }]);
    }
  };

  const updateQuantity = (productId: string, newQuantity: number) => {
    const item = cart.find((i) => i.product.id === productId);
    if (!item) return;

    if (newQuantity <= 0) {
      removeFromCart(productId);
    } else if (newQuantity <= item.product.stock_quantity) {
      setCart(
        cart.map((i) => (i.product.id === productId ? { ...i, quantity: newQuantity } : i))
      );
    }
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter((item) => item.product.id !== productId));
  };

  const getCartTotal = () => {
    return cart.reduce((total, item) => total + item.product.price * item.quantity, 0);
  };

  const groupCartByFarmer = () => {
    const grouped: { [farmerId: string]: CartItem[] } = {};
    cart.forEach((item) => {
      if (!grouped[item.product.farmer_id]) {
        grouped[item.product.farmer_id] = [];
      }
      grouped[item.product.farmer_id].push(item);
    });
    return grouped;
  };

  const handleCheckout = async () => {
    if (!checkoutData.delivery_address) {
      alert('Please enter a delivery address');
      return;
    }

    try {
      const groupedCart = groupCartByFarmer();

      for (const [farmerId, items] of Object.entries(groupedCart)) {
        const orderTotal = items.reduce(
          (sum, item) => sum + item.product.price * item.quantity,
          0
        );

        const { data: order, error: orderError } = await supabase
          .from('orders')
          .insert({
            buyer_id: user?.id,
            farmer_id: farmerId,
            total_amount: orderTotal,
            status: 'pending',
            delivery_address: checkoutData.delivery_address,
            notes: checkoutData.notes,
          })
          .select()
          .single();

        if (orderError) throw orderError;

        const orderItems = items.map((item) => ({
          order_id: order.id,
          product_id: item.product.id,
          quantity: item.quantity,
          price_at_purchase: item.product.price,
          subtotal: item.product.price * item.quantity,
        }));

        const { error: itemsError } = await supabase.from('order_items').insert(orderItems);

        if (itemsError) throw itemsError;

        for (const item of items) {
          await supabase
            .from('products')
            .update({
              stock_quantity: item.product.stock_quantity - item.quantity,
            })
            .eq('id', item.product.id);
        }
      }

      setCart([]);
      setIsCheckoutOpen(false);
      setIsCartOpen(false);
      alert('Order placed successfully!');
      loadProducts();
    } catch (error) {
      console.error('Error placing order:', error);
      alert('Failed to place order. Please try again.');
    }
  };

  const categories = [
    { value: 'all', label: 'All Categories' },
    { value: 'vegetables', label: 'Vegetables' },
    { value: 'fruits', label: 'Fruits' },
    { value: 'grains', label: 'Grains' },
    { value: 'dairy', label: 'Dairy' },
    { value: 'meat', label: 'Meat' },
    { value: 'eggs', label: 'Eggs' },
    { value: 'honey', label: 'Honey' },
    { value: 'other', label: 'Other' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Marketplace</h1>
            <p className="text-gray-600">Welcome, {user?.full_name}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onNavigateToOrders}>
              <ShoppingBag size={20} />
            </Button>
            <Button variant="secondary" onClick={() => setIsCartOpen(true)}>
              <div className="flex items-center gap-2">
                <ShoppingCart size={20} />
                {cart.length > 0 && (
                  <span className="bg-emerald-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                    {cart.length}
                  </span>
                )}
              </div>
            </Button>
            <Button variant="secondary" onClick={signOut}>
              <LogOut size={20} />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 space-y-4">
          <Input
            placeholder="Search products..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <Select
            options={categories}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          />
        </div>

        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <Card className="text-center py-12">
            <Package size={48} className="mx-auto text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No products found</h3>
            <p className="text-gray-600">Try adjusting your search or filters</p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => (
              <Card key={product.id} hover>
                {product.image_url && (
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="w-full h-48 object-cover rounded-lg mb-4"
                  />
                )}
                <div className="mb-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">{product.name}</h3>
                  <p className="text-gray-600 text-sm mb-3">{product.description}</p>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-emerald-600 font-semibold text-xl">
                      ${product.price}/{product.unit}
                    </span>
                    <span className="text-gray-600 text-sm">
                      {product.stock_quantity} available
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 capitalize">{product.category}</p>
                </div>
                <Button fullWidth onClick={() => addToCart(product)}>
                  <div className="flex items-center justify-center gap-2">
                    <ShoppingCart size={18} />
                    Add to Cart
                  </div>
                </Button>
              </Card>
            ))}
          </div>
        )}
      </main>

      <Modal
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        title="Shopping Cart"
        maxWidth="lg"
      >
        {cart.length === 0 ? (
          <div className="text-center py-8">
            <ShoppingCart size={48} className="mx-auto text-gray-400 mb-4" />
            <p className="text-gray-600">Your cart is empty</p>
          </div>
        ) : (
          <>
            <div className="space-y-4 mb-6">
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  className="flex gap-4 items-center border-b border-gray-200 pb-4"
                >
                  {item.product.image_url && (
                    <img
                      src={item.product.image_url}
                      alt={item.product.name}
                      className="w-20 h-20 object-cover rounded"
                    />
                  )}
                  <div className="flex-1">
                    <h4 className="font-medium text-gray-900">{item.product.name}</h4>
                    <p className="text-gray-600 text-sm">
                      ${item.product.price}/{item.product.unit}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                    >
                      <Minus size={16} />
                    </Button>
                    <span className="w-8 text-center">{item.quantity}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                    >
                      <Plus size={16} />
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => removeFromCart(item.product.id)}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-gray-900">
                      ${(item.product.price * item.quantity).toFixed(2)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-gray-200 pt-4">
              <div className="flex justify-between items-center mb-4">
                <span className="text-lg font-semibold text-gray-900">Total:</span>
                <span className="text-2xl font-bold text-emerald-600">
                  ${getCartTotal().toFixed(2)}
                </span>
              </div>
              <Button
                fullWidth
                onClick={() => {
                  setIsCartOpen(false);
                  setIsCheckoutOpen(true);
                }}
              >
                Proceed to Checkout
              </Button>
            </div>
          </>
        )}
      </Modal>

      <Modal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        title="Checkout"
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="bg-gray-50 p-4 rounded-lg">
            <h3 className="font-semibold mb-2">Order Summary</h3>
            <div className="space-y-2">
              {cart.map((item) => (
                <div key={item.product.id} className="flex justify-between text-sm">
                  <span>
                    {item.product.name} x {item.quantity}
                  </span>
                  <span>${(item.product.price * item.quantity).toFixed(2)}</span>
                </div>
              ))}
              <div className="border-t border-gray-300 pt-2 flex justify-between font-semibold">
                <span>Total:</span>
                <span className="text-emerald-600">${getCartTotal().toFixed(2)}</span>
              </div>
            </div>
          </div>

          <Input
            label="Delivery Address"
            value={checkoutData.delivery_address}
            onChange={(e) =>
              setCheckoutData({ ...checkoutData, delivery_address: e.target.value })
            }
            required
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Order Notes (Optional)
            </label>
            <textarea
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              rows={3}
              value={checkoutData.notes}
              onChange={(e) => setCheckoutData({ ...checkoutData, notes: e.target.value })}
              placeholder="Any special instructions or preferences..."
            />
          </div>

          <div className="flex gap-2">
            <Button fullWidth onClick={handleCheckout}>
              Place Order
            </Button>
            <Button variant="secondary" onClick={() => setIsCheckoutOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
