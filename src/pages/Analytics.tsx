import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, Order, OrderItem, Product } from '../lib/supabase';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ArrowLeft, DollarSign, ShoppingBag, TrendingUp, Package } from 'lucide-react';

interface AnalyticsProps {
  onBack: () => void;
}

interface ProductStats {
  product: Product;
  totalSold: number;
  revenue: number;
  orderCount: number;
}

export function Analytics({ onBack }: AnalyticsProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalRevenue: 0,
    totalOrders: 0,
    pendingOrders: 0,
    completedOrders: 0,
    totalProducts: 0,
  });
  const [productStats, setProductStats] = useState<ProductStats[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadAnalytics = async () => {
    try {
      const { data: orders, error: ordersError } = await supabase
        .from('orders')
        .select('*')
        .eq('farmer_id', user?.id);

      if (ordersError) throw ordersError;

      const { data: products, error: productsError } = await supabase
        .from('products')
        .select('*')
        .eq('farmer_id', user?.id);

      if (productsError) throw productsError;

      const totalRevenue = orders
        ?.filter((o) => o.status === 'completed')
        .reduce((sum, order) => sum + order.total_amount, 0) || 0;

      const pendingOrders = orders?.filter((o) => o.status === 'pending').length || 0;
      const completedOrders = orders?.filter((o) => o.status === 'completed').length || 0;

      setStats({
        totalRevenue,
        totalOrders: orders?.length || 0,
        pendingOrders,
        completedOrders,
        totalProducts: products?.length || 0,
      });

      const productStatsMap = new Map<string, ProductStats>();

      for (const product of products || []) {
        productStatsMap.set(product.id, {
          product,
          totalSold: 0,
          revenue: 0,
          orderCount: 0,
        });
      }

      for (const order of orders || []) {
        if (order.status === 'completed') {
          const { data: items, error: itemsError } = await supabase
            .from('order_items')
            .select('*')
            .eq('order_id', order.id);

          if (itemsError) throw itemsError;

          for (const item of items || []) {
            const stat = productStatsMap.get(item.product_id);
            if (stat) {
              stat.totalSold += item.quantity;
              stat.revenue += item.subtotal;
              stat.orderCount += 1;
              productStatsMap.set(item.product_id, stat);
            }
          }
        }
      }

      const sortedProductStats = Array.from(productStatsMap.values())
        .filter((stat) => stat.revenue > 0)
        .sort((a, b) => b.revenue - a.revenue);

      setProductStats(sortedProductStats);

      const recentOrdersList = orders
        ?.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 5) || [];

      setRecentOrders(recentOrdersList);
    } catch (error) {
      console.error('Error loading analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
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

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Button variant="secondary" onClick={onBack}>
              <ArrowLeft size={20} />
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Sales Analytics</h1>
              <p className="text-gray-600">Track your performance and insights</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <Card>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Total Revenue</p>
                    <p className="text-3xl font-bold text-emerald-600">
                      ${stats.totalRevenue.toFixed(2)}
                    </p>
                  </div>
                  <div className="bg-emerald-100 p-3 rounded-full">
                    <DollarSign size={24} className="text-emerald-600" />
                  </div>
                </div>
              </Card>

              <Card>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Total Orders</p>
                    <p className="text-3xl font-bold text-gray-900">{stats.totalOrders}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {stats.completedOrders} completed
                    </p>
                  </div>
                  <div className="bg-blue-100 p-3 rounded-full">
                    <ShoppingBag size={24} className="text-blue-600" />
                  </div>
                </div>
              </Card>

              <Card>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Pending Orders</p>
                    <p className="text-3xl font-bold text-yellow-600">{stats.pendingOrders}</p>
                    <p className="text-xs text-gray-500 mt-1">Awaiting confirmation</p>
                  </div>
                  <div className="bg-yellow-100 p-3 rounded-full">
                    <TrendingUp size={24} className="text-yellow-600" />
                  </div>
                </div>
              </Card>

              <Card>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Total Products</p>
                    <p className="text-3xl font-bold text-gray-900">{stats.totalProducts}</p>
                    <p className="text-xs text-gray-500 mt-1">Listed products</p>
                  </div>
                  <div className="bg-gray-100 p-3 rounded-full">
                    <Package size={24} className="text-gray-600" />
                  </div>
                </div>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <Card>
                <h2 className="text-xl font-semibold text-gray-900 mb-4">
                  Top Selling Products
                </h2>
                {productStats.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No sales data available yet
                  </div>
                ) : (
                  <div className="space-y-4">
                    {productStats.slice(0, 5).map((stat, index) => (
                      <div key={stat.product.id} className="flex items-center gap-4">
                        <div className="flex items-center justify-center w-8 h-8 bg-emerald-100 text-emerald-600 rounded-full font-semibold">
                          {index + 1}
                        </div>
                        <div className="flex-1">
                          <p className="font-medium text-gray-900">{stat.product.name}</p>
                          <p className="text-sm text-gray-600">
                            {stat.totalSold} {stat.product.unit} sold · {stat.orderCount} orders
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-emerald-600">
                            ${stat.revenue.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <h2 className="text-xl font-semibold text-gray-900 mb-4">Recent Orders</h2>
                {recentOrders.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">No orders yet</div>
                ) : (
                  <div className="space-y-4">
                    {recentOrders.map((order) => (
                      <div key={order.id} className="border-b border-gray-200 pb-4 last:border-0">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <p className="text-sm text-gray-600">
                              Order #{order.id.slice(0, 8)}
                            </p>
                            <p className="text-xs text-gray-500">{formatDate(order.created_at)}</p>
                          </div>
                          <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(order.status)}`}>
                            {order.status}
                          </span>
                        </div>
                        <p className="font-semibold text-emerald-600">
                          ${order.total_amount.toFixed(2)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {productStats.length > 0 && (
              <Card className="mt-8">
                <h2 className="text-xl font-semibold text-gray-900 mb-4">Product Performance</h2>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">
                          Product
                        </th>
                        <th className="text-right py-3 px-4 text-sm font-medium text-gray-700">
                          Quantity Sold
                        </th>
                        <th className="text-right py-3 px-4 text-sm font-medium text-gray-700">
                          Orders
                        </th>
                        <th className="text-right py-3 px-4 text-sm font-medium text-gray-700">
                          Revenue
                        </th>
                        <th className="text-right py-3 px-4 text-sm font-medium text-gray-700">
                          Avg. Price
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {productStats.map((stat) => (
                        <tr key={stat.product.id} className="border-b border-gray-100">
                          <td className="py-3 px-4">
                            <p className="font-medium text-gray-900">{stat.product.name}</p>
                            <p className="text-xs text-gray-500 capitalize">
                              {stat.product.category}
                            </p>
                          </td>
                          <td className="text-right py-3 px-4 text-gray-900">
                            {stat.totalSold} {stat.product.unit}
                          </td>
                          <td className="text-right py-3 px-4 text-gray-900">
                            {stat.orderCount}
                          </td>
                          <td className="text-right py-3 px-4 font-semibold text-emerald-600">
                            ${stat.revenue.toFixed(2)}
                          </td>
                          <td className="text-right py-3 px-4 text-gray-900">
                            ${(stat.revenue / stat.totalSold).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  );
}
