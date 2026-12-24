import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScreenHeader } from '../components/ScreenHeader';
import { Package, Download, Loader2, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { dbClient } from '../lib/dbClient';
import { useAuth } from '../lib/AuthContext';
import { useTranslation } from 'react-i18next';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getLogoPngBase64 } from '../lib/pdfLogo';

interface OrderItem {
  productId?: string;
  productName?: string;
  quantity?: number;
  unit?: string;
  price?: number;
  totalAmount?: number;
}

interface Order {
  id: string;
  buyerName?: string;
  buyerPhone?: string;
  deliveryAddress?: string;
  status?: string;
  paymentStatus?: string;
  totalAmount?: number;
  createdAt?: string;
  items?: OrderItem[];
}

export function FarmerOrdersScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    const unsub = dbClient.subscribe(
      'orders',
      [
        { field: 'buyerId', op: '==', value: user.uid },
        { field: 'isAgriInput', op: '==', value: true },
      ],
      (items) => {
        const sorted = [...(Array.isArray(items) ? items : [])].sort((a, b) => {
          const ta = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tb = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
          return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
        });
        setOrders(sorted);
        setLoading(false);
      }
    );
    return () => { unsub(); };
  }, [user]);

  const downloadInvoice = async (order: Order) => {
    setPdfError(null);
    try {
      const doc = new jsPDF();
      const logoUrl = await getLogoPngBase64().catch(() => null);
      const shortId = (order.id || 'ORDER').slice(0, 8).toUpperCase();

      doc.setFillColor(0, 82, 35);
      doc.rect(0, 0, 210, 40, 'F');

      if (logoUrl) {
        doc.addImage(logoUrl, 'PNG', 14, 10, 20, 20);
      }

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(26);
      doc.setFont('helvetica', 'bold');
      doc.text('KisanSaathi', 40, 22);

      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      doc.text('Agri-Input Order Invoice', 40, 31);

      doc.text(`Order #: ${shortId}`, 130, 22);
      const parsedDate = order.createdAt ? new Date(order.createdAt) : new Date();
      const orderDate = Number.isNaN(parsedDate.getTime())
        ? 'N/A'
        : parsedDate.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
      doc.text(`Date: ${orderDate}`, 130, 31);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('Bill To:', 14, 55);
      doc.setFont('helvetica', 'normal');
      doc.text(`Name: ${order.buyerName || user?.name || 'Farmer'}`, 14, 62);
      doc.text(`Phone: ${order.buyerPhone || user?.phone || 'N/A'}`, 14, 69);
      doc.text(`Address: ${order.deliveryAddress || 'N/A'}`, 14, 76);

      doc.setFont('helvetica', 'bold');
      doc.text('Order Details:', 130, 55);
      doc.setFont('helvetica', 'normal');
      doc.text(`Delivery Status: ${order.status || 'Pending'}`, 130, 62);
      doc.text(`Payment Status: ${order.paymentStatus || 'Pending'}`, 130, 69);

      const safeItems = Array.isArray(order.items) ? order.items : [];
      const tableBody = safeItems.map((item, index) => [
        index + 1,
        item.productName || 'Item',
        `${Number(item.quantity) || 0} ${item.unit || 'unit'}`,
        `Rs. ${(Number(item.price) || 0).toFixed(2)}`,
        `Rs. ${(Number(item.totalAmount) || 0).toFixed(2)}`,
      ]);

      autoTable(doc, {
        startY: 90,
        head: [['#', 'Item Description', 'Qty', 'Unit Price', 'Total']],
        body: tableBody,
        theme: 'grid',
        headStyles: { fillColor: [22, 163, 74], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 10, cellPadding: 5 },
        columnStyles: {
          0: { cellWidth: 15 },
          3: { halign: 'right' },
          4: { halign: 'right', fontStyle: 'bold' },
        },
      });

      const docWithTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
      const finalY = docWithTable.lastAutoTable?.finalY || 150;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text(`Grand Total: Rs. ${(Number(order.totalAmount) || 0).toFixed(2)}`, 140, finalY + 15);

      doc.setFontSize(10);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(128, 128, 128);
      doc.text('Thank you for choosing KisanSaathi Agri-Input Store!', 105, 280, { align: 'center' });

      doc.save(`KisanSaathi_Invoice_${shortId}.pdf`);
    } catch {
      setPdfError('Failed to generate invoice PDF. Please try again.');
    }
  };

  const getStatusClass = (status?: string) => {
    if (status === 'Delivered') {
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    }
    if (status === 'Dispatched') {
      return 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
    }
    if (status === 'Accepted') {
      return 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    }
    return 'bg-gray-100 text-gray-700 border border-gray-200 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200';
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <ScreenHeader
        title={t('my_orders', 'My Agri Orders')}
        subtitle={`${orders.length} order${orders.length === 1 ? '' : 's'} placed`}
        onBack={() => { navigate(-1); }}
      />

      <div className="p-4 space-y-4">
        {pdfError && (
          <div
            role="alert"
            className="flex items-center gap-2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold px-3.5 py-2.5 rounded-2xl"
          >
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            <span>{pdfError}</span>
          </div>
        )}

        <div className="mb-2 flex items-center gap-3">
          <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-900/30 rounded-2xl flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-inner shrink-0">
            <Package size={24} aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-black text-gray-900 dark:text-gray-100">Order History</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Track and download invoices for your purchases</p>
          </div>
        </div>

        <div className="space-y-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-gray-500 dark:text-gray-400 gap-2">
              <Loader2 size={28} className="animate-spin text-primary" />
              <span className="text-sm font-medium">Loading orders...</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="text-center py-14 px-6 bg-white dark:bg-gray-800 rounded-3xl border border-gray-200 dark:border-gray-700 shadow-xs">
              <Package size={44} className="mx-auto text-gray-300 dark:text-gray-600 mb-3" aria-hidden="true" />
              <p className="text-gray-700 dark:text-gray-200 font-bold text-base">No orders placed yet.</p>
              <p className="text-gray-500 dark:text-gray-400 text-xs mt-1">Your purchased items will appear here.</p>
              <button
                type="button"
                onClick={() => { navigate('/shop'); }}
                className="mt-5 bg-primary hover:bg-primary-dark text-primary-foreground px-6 py-2.5 rounded-full font-bold text-sm shadow-md transition-colors"
              >
                Go to Shop
              </button>
            </div>
          ) : (
            orders.map((o, index) => (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.04, 0.3) }}
                key={o.id}
                className="bg-white dark:bg-gray-800 p-4 rounded-3xl shadow-xs border border-gray-100 dark:border-gray-700"
              >
                <div className="flex justify-between items-start gap-2 mb-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-black tracking-wider text-primary dark:text-primary-light mb-0.5 uppercase">
                      ORDER #{(o.id || '').slice(0, 8)}
                    </div>
                    <div className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                      {o.createdAt && !Number.isNaN(new Date(o.createdAt).getTime())
                        ? new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                        : 'Recent'}
                    </div>
                  </div>
                  <span className={`text-[10px] px-2.5 py-1 rounded-md font-bold uppercase tracking-wider shrink-0 ${getStatusClass(o.status)}`}>
                    {o.status || 'Pending'}
                  </span>
                </div>

                <div className="bg-gray-50 dark:bg-gray-700/50 rounded-2xl p-3.5 mb-3">
                  <div className="space-y-1.5">
                    {(o.items || []).map((item, idx) => (
                      <div key={`${item.productId || item.productName || 'item'}_${idx}`} className="flex justify-between gap-2 text-sm">
                        <span className="text-gray-700 dark:text-gray-200 font-medium truncate">
                          {item.quantity}× {item.productName || 'Item'}
                        </span>
                        <span className="font-bold text-gray-900 dark:text-gray-100 shrink-0">
                          ₹{(Number(item.totalAmount) || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-gray-200 dark:border-gray-600 flex justify-between items-center">
                    <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Total Amount</span>
                    <span className="text-lg font-black text-primary dark:text-primary-light">
                      ₹{(Number(o.totalAmount) || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <div
                    className={`flex-1 flex items-center justify-center py-2.5 rounded-xl text-xs font-bold border ${
                      o.paymentStatus === 'Done'
                        ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/50 dark:text-green-300 dark:border-green-800'
                        : 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800'
                    }`}
                  >
                    Payment: {o.paymentStatus === 'Done' ? 'Paid' : 'Pay on Delivery'}
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadInvoice(o)}
                    className="flex-1 flex items-center justify-center gap-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 py-2.5 rounded-xl text-xs font-bold transition-colors"
                  >
                    <Download size={14} aria-hidden="true" />
                    <span>Invoice</span>
                  </button>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
