import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, Order, OrderItem, Product, User } from '../lib/supabase';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Modal } from '../components/Modal';
import { ArrowLeft, Package, Clock, CheckCircle, XCircle } from 'lucide-react';

interface OrderWithDetails extends Order {
  items?: (OrderItem & { product: Product })[];
  buyer?: User;
  farmer?: User;
}

interface OrdersProps {
  onBack: () => void;
}

export function Orders({ onBack }: OrdersProps) {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderWithDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadOrders();
  }, []);

  const loadOrders = async () => {
    try {
      let query = supabase.from('orders').select('*');

      if (user?.role === 'farmer') {
        query = query.eq('farmer_id', user.id);
      } else {
        query = query.eq('buyer_id', user?.id);
      }

      const { data: ordersData, error: ordersError } = await query.order('created_at', {
        ascending: false,
      });

      if (ordersError) throw ordersError;

      const ordersWithDetails = await Promise.all(
        (ordersData || []).map(async (order) => {
          const { data: items, error: itemsError } = await supabase
            .from('order_items')
            .select('*, product:products(*)')
            .eq('order_id', order.id);

          if (itemsError) throw itemsError;

          let otherUser = null;
          const otherUserId = user?.role === 'farmer' ? order.buyer_id : order.farmer_id;

          const { data: userData } = await supabase
            .from('users')
            .select('*')
            .eq('id', otherUserId)
            .maybeSingle();

          if (userData) {
            otherUser = userData;
          }

          return {
            ...order,
            items: items as (OrderItem & { product: Product })[],
            [user?.role === 'farmer' ? 'buyer' : 'farmer']: otherUser,
          };
        })
      );

      setOrders(ordersWithDetails);
    } catch (error) {
      console.error('Error loading orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateOrderStatus = async (orderId: string, newStatus: Order['status']) => {
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', orderId);

      if (error) throw error;

      loadOrders();
      setSelectedOrder(null);
    } catch (error) {
      console.error('Error updating order status:', error);
    }
  };

  const getStatusColor = (status: Order['status']) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'confirmed':
        return 'bg-blue-100 text-blue-800';
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'cancelled':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: Order['status']) => {
    switch (status) {
      case 'pending':
        return <Clock size={20} />;
      case 'confirmed':
        return <Package size={20} />;
      case 'completed':
        return <CheckCircle size={20} />;
      case 'cancelled':
        return <XCircle size={20} />;
      default:
        return <Package size={20} />;
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Button variant="secondary" onClick={onBack}>
              <ArrowLeft size={20} />
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
              <p className="text-gray-600">
                {user?.role === 'farmer' ? 'Manage incoming orders' : 'Your order history'}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
          </div>
        ) : orders.length === 0 ? (
          <Card className="text-center py-12">
            <Package size={48} className="mx-auto text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No orders yet</h3>
            <p className="text-gray-600">
              {user?.role === 'farmer'
                ? 'Orders from buyers will appear here'
                : 'Start shopping to place your first order'}
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <Card
                key={order.id}
                hover
                className="cursor-pointer"
                onClick={() => setSelectedOrder(order)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      {getStatusIcon(order.status)}
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(order.status)}`}>
                        {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mb-1">
                      Order #{order.id.slice(0, 8)}
                    </p>
                    <p className="text-sm text-gray-600 mb-2">
                      {user?.role === 'farmer'
                        ? `Buyer: ${order.buyer?.full_name || 'Unknown'}`
                        : `Farmer: ${order.farmer?.full_name || 'Unknown'}`}
                    </p>
                    <p className="text-xs text-gray-500">{formatDate(order.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-emerald-600">
                      ${order.total_amount.toFixed(2)}
                    </p>
                    <p className="text-sm text-gray-600 mt-1">
                      {order.items?.length || 0} item(s)
                    </p>
                  </div>
                </div>
                {order.notes && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <p className="text-sm text-gray-600">
                      <span className="font-medium">Notes:</span> {order.notes}
                    </p>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </main>

      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title="Order Details"
        maxWidth="lg"
      >
        {selectedOrder && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {getStatusIcon(selectedOrder.status)}
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(selectedOrder.status)}`}>
                  {selectedOrder.status.charAt(0).toUpperCase() + selectedOrder.status.slice(1)}
                </span>
              </div>
              <p className="text-sm text-gray-600">
                Order #{selectedOrder.id.slice(0, 8)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm font-medium text-gray-700">
                  {user?.role === 'farmer' ? 'Buyer' : 'Farmer'}
                </p>
                <p className="text-gray-900">
                  {user?.role === 'farmer'
                    ? selectedOrder.buyer?.full_name
                    : selectedOrder.farmer?.full_name}
                </p>
                <p className="text-sm text-gray-600">
                  {user?.role === 'farmer'
                    ? selectedOrder.buyer?.email
                    : selectedOrder.farmer?.email}
                </p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-700">Order Date</p>
                <p className="text-gray-900">{formatDate(selectedOrder.created_at)}</p>
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700 mb-1">Delivery Address</p>
              <p className="text-gray-900">{selectedOrder.delivery_address}</p>
            </div>

            {selectedOrder.notes && (
              <div>
                <p className="text-sm font-medium text-gray-700 mb-1">Notes</p>
                <p className="text-gray-900">{selectedOrder.notes}</p>
              </div>
            )}

            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">Order Items</p>
              <div className="space-y-3">
                {selectedOrder.items?.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between items-center border-b border-gray-200 pb-3"
                  >
                    <div>
                      <p className="font-medium text-gray-900">{item.product.name}</p>
                      <p className="text-sm text-gray-600">
                        ${item.price_at_purchase} × {item.quantity} {item.product.unit}
                      </p>
                    </div>
                    <p className="font-semibold text-gray-900">${item.subtotal.toFixed(2)}</p>
                  </div>
                ))}
                <div className="flex justify-between items-center pt-2">
                  <p className="text-lg font-semibold text-gray-900">Total</p>
                  <p className="text-2xl font-bold text-emerald-600">
                    ${selectedOrder.total_amount.toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            {user?.role === 'farmer' && selectedOrder.status === 'pending' && (
              <div className="flex gap-2 pt-4">
                <Button
                  variant="success"
                  fullWidth
                  onClick={() => updateOrderStatus(selectedOrder.id, 'confirmed')}
                >
                  Confirm Order
                </Button>
                <Button
                  variant="danger"
                  fullWidth
                  onClick={() => updateOrderStatus(selectedOrder.id, 'cancelled')}
                >
                  Cancel Order
                </Button>
              </div>
            )}

            {user?.role === 'farmer' && selectedOrder.status === 'confirmed' && (
              <Button
                variant="success"
                fullWidth
                onClick={() => updateOrderStatus(selectedOrder.id, 'completed')}
              >
                Mark as Completed
              </Button>
            )}

            {user?.role === 'buyer' && selectedOrder.status === 'pending' && (
              <Button
                variant="danger"
                fullWidth
                onClick={() => updateOrderStatus(selectedOrder.id, 'cancelled')}
              >
                Cancel Order
              </Button>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
