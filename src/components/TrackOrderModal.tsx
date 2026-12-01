import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  Package,
  PackageSearch,
  Phone,
  Search,
  ShoppingBag,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  OrderTrackingHistoryEntry,
  OrderTrackingStatus,
  PublicOrderTrackSummary,
} from '../types/business';
import { api, formatApiError } from '../utils/api';
import {
  ORDER_TRACKING_STEPS,
  formatCurrency,
  formatDateDDMMYYYY,
  suggestTrackingUrl,
} from '../utils/calculations';
import { getOptimizedMediaUrl } from '../utils/cloudinary';

interface TrackOrderModalProps {
  open: boolean;
  onClose: () => void;
  currencySymbol?: string;
  defaultPhone?: string;
}

const getTrackingStatusBadgeClass = (status: OrderTrackingStatus): string => {
  switch (status) {
    case 'Delivered':
      return 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]';
    case 'Out for Delivery':
      return 'border-[#A5F3FC] bg-[#ECFEFF] text-[#0E7490]';
    case 'Shipped':
      return 'border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]';
    case 'Packed':
      return 'border-[#FBCFE8] bg-[#FDF2F8] text-[#BE185D]';
    case 'Confirmed':
      return 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]';
    case 'Cancelled':
      return 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]';
    case 'Placed':
    default:
      return 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]';
  }
};

export const TrackOrderModal: React.FC<TrackOrderModalProps> = ({
  open,
  onClose,
  currencySymbol = '₹',
  defaultPhone = '',
}) => {
  const [orderIdInput, setOrderIdInput] = useState('');
  const [phoneInput, setPhoneInput] = useState(defaultPhone);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [results, setResults] = useState<PublicOrderTrackSummary[]>([]);
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);

  useEffect(() => {
    if (open && defaultPhone && !phoneInput.trim() && !hasSearched) {
      setPhoneInput(defaultPhone);
    }
  }, [open, defaultPhone, phoneInput, hasSearched]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOrder = orderIdInput.trim();
    const cleanedPhone = phoneInput.trim();
    const phoneDigits = cleanedPhone.replace(/[^\d]/g, '');

    if (!cleanedOrder && phoneDigits.length < 6) {
      setErrorMsg(
        'Please enter your Order ID (e.g. ORD-001) and/or a valid phone number.'
      );
      return;
    }

    setErrorMsg('');
    setSearching(true);
    try {
      const matched = await api.trackCustomerOrders({
        orderId: cleanedOrder || undefined,
        phone: cleanedPhone || undefined,
      });
      setResults(matched);
      setHasSearched(true);
    } catch (err) {
      setErrorMsg(
        formatApiError(err, 'Unable to check order status right now. Please try again.')
      );
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setOrderIdInput('');
    setPhoneInput(defaultPhone || '');
    setResults([]);
    setHasSearched(false);
    setErrorMsg('');
  };

  const handleCopyTracking = async (id: string, value: string) => {
    const clean = String(value || '').trim();
    if (!clean) return;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(clean);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = clean;
        textarea.setAttribute('readonly', '');
        textarea.className = 'fixed -top-96 left-0 opacity-0 pointer-events-none';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedTrackingId(id);
      window.setTimeout(() => {
        setCopiedTrackingId((prev) => (prev === id ? null : prev));
      }, 1800);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Track Order"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#E6D9EE] bg-[#FDF9FC] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#EFE2F5] bg-white/95 backdrop-blur-md px-5 py-4 rounded-t-3xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F3E8FF] to-[#FCE7F3] text-[#7E22CE] flex items-center justify-center shrink-0">
              <PackageSearch className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display-serif text-base sm:text-lg font-bold text-[#1F122B] truncate">
                Track Your Order
              </h2>
              <p className="text-[11px] text-[#6B5B7B] truncate">
                Enter your Order ID and/or checkout phone number
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-[#E6D9EE] bg-white text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Lookup Form */}
          <form
            onSubmit={handleSearch}
            className="rounded-2xl border border-[#EFE2F5] bg-white p-4 space-y-3 shadow-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6B5B7B] mb-1">
                  Order ID
                </label>
                <div className="relative">
                  <Package className="w-4 h-4 text-[#9333EA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={orderIdInput}
                    onChange={(e) => setOrderIdInput(e.target.value)}
                    placeholder="e.g. ORD-001"
                    className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] pl-9 pr-3 py-2.5 text-sm font-mono-num text-[#1F122B] placeholder:text-[#9D8EB0] focus:border-[#9333EA] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6B5B7B] mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#DB2777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] pl-9 pr-3 py-2.5 text-sm font-mono-num text-[#1F122B] placeholder:text-[#9D8EB0] focus:border-[#9333EA] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs font-semibold text-[#BE123C]">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={searching}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7E22CE] to-[#DB2777] px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {searching ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking Order...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Track Order</span>
                  </>
                )}
              </button>
              {(hasSearched || orderIdInput || phoneInput) && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center justify-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3.5 py-2.5 text-xs font-semibold text-[#4A3B59] hover:border-[#9333EA] hover:text-[#7E22CE] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          {/* Not Found State */}
          {hasSearched && !searching && results.length === 0 && (
            <div className="rounded-2xl border border-[#FECDD3] bg-white p-6 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF1F2] text-[#BE123C] flex items-center justify-center mx-auto">
                <PackageSearch className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-[#1F122B]">
                Order not found
              </h3>
              <p className="text-xs text-[#6B5B7B] max-w-sm mx-auto leading-relaxed">
                We couldn&apos;t find a matching order. Please double-check your Order ID (like ORD-001) or the phone number used while placing the order.
              </p>
            </div>
          )}

          {/* Results List */}
          {results.length > 0 && (
            <div className="space-y-4">
              {results.map((order) => {
                const isCancelled = order.trackingStatus === 'Cancelled';
                const activeStepIdx = ORDER_TRACKING_STEPS.indexOf(
                  order.trackingStatus
                );
                const historyByStatus = new Map<
                  OrderTrackingStatus,
                  OrderTrackingHistoryEntry
                >();
                (order.trackingHistory || []).forEach((entry) => {
                  if (entry?.status) {
                    historyByStatus.set(entry.status, entry);
                  }
                });
                const courierLink = order.courierPartner
                  ? suggestTrackingUrl(order.courierPartner)
                  : '';

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-[#E6D9EE] bg-white p-4 space-y-4 shadow-xs"
                  >
                    {/* Header Row */}
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F4ECF8] pb-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num text-sm font-bold text-[#6D28D9]">
                            {order.orderNumber}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getTrackingStatusBadgeClass(
                              order.trackingStatus
                            )}`}
                          >
                            {isCancelled ? (
                              <XCircle className="w-3 h-3" />
                            ) : (
                              <Truck className="w-3 h-3" />
                            )}
                            <span>{order.trackingStatus}</span>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B5B7B]">
                          {order.customerFirstName && (
                            <span>Customer: {order.customerFirstName}</span>
                          )}
                          {order.deliveryCityState && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#9333EA]" />
                              {order.deliveryCityState}
                            </span>
                          )}
                          <span>Payment: {order.paymentMethod}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono-num text-sm font-bold text-[#1F122B]">
                          {formatCurrency(order.totalAmount, currencySymbol)}
                        </div>
                        <div className="text-[11px] font-mono-num text-[#6B5B7B]">
                          Updated: {formatDateDDMMYYYY(order.trackingUpdatedDate || order.orderDate)}
                        </div>
                      </div>
                    </div>

                    {/* Dates Summary */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl border border-[#F4ECF8] bg-[#FDF9FC] px-3 py-2">
                        <div className="text-[10px] text-[#6B5B7B] flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#7E22CE]" />
                          <span>Order Date</span>
                        </div>
                        <div className="font-mono-num font-bold text-[#1F122B] mt-0.5">
                          {formatDateDDMMYYYY(order.orderDate) || '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#F4ECF8] bg-[#FDF9FC] px-3 py-2">
                        <div className="text-[10px] text-[#6B5B7B] flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-[#15803D]" />
                          <span>Last Updated</span>
                        </div>
                        <div className="font-mono-num font-bold text-[#1F122B] mt-0.5">
                          {formatDateDDMMYYYY(order.trackingUpdatedDate) || '—'}
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-1 rounded-xl border border-[#F4ECF8] bg-[#FDF9FC] px-3 py-2">
                        <div className="text-[10px] text-[#6B5B7B] flex items-center gap-1">
                          <Truck className="w-3 h-3 text-[#DB2777]" />
                          <span>Est. Delivery</span>
                        </div>
                        <div className="font-mono-num font-bold text-[#1F122B] mt-0.5">
                          {isCancelled
                            ? 'Cancelled'
                            : formatDateDDMMYYYY(order.estimatedDeliveryDate) || '—'}
                        </div>
                      </div>
                    </div>

                    {/* Step-by-Step Status Timeline */}
                    <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDFBFE] p-3.5 space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                        Order Status Timeline
                      </div>

                      {isCancelled ? (
                        <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 flex items-start gap-2.5 text-xs text-[#BE123C]">
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <div className="font-bold">Order Cancelled</div>
                            <div className="text-[11px] font-mono-num">
                              Updated on{' '}
                              {formatDateDDMMYYYY(
                                historyByStatus.get('Cancelled')?.date ||
                                  order.trackingUpdatedDate
                              )}
                            </div>
                            {historyByStatus.get('Cancelled')?.note && (
                              <div className="text-[11px]">
                                {historyByStatus.get('Cancelled')?.note}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {ORDER_TRACKING_STEPS.map((step, idx) => {
                            const completed =
                              activeStepIdx >= 0 && idx <= activeStepIdx;
                            const isCurrent = idx === activeStepIdx;
                            const stepEntry = historyByStatus.get(step);
                            const fallbackStepDate =
                              step === 'Placed'
                                ? formatDateDDMMYYYY(order.orderDate)
                                : isCurrent
                                  ? formatDateDDMMYYYY(order.trackingUpdatedDate)
                                  : '';
                            const shownDate = stepEntry?.date
                              ? formatDateDDMMYYYY(stepEntry.date)
                              : completed
                                ? fallbackStepDate
                                : '';

                            return (
                              <div
                                key={step}
                                className="flex items-start gap-2.5"
                              >
                                <div className="flex flex-col items-center pt-0.5">
                                  <div
                                    className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                                      completed
                                        ? isCurrent
                                          ? 'border-[#DB2777] bg-gradient-to-br from-[#7E22CE] to-[#DB2777] text-white'
                                          : 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                                        : 'border-[#E6D9EE] bg-white text-[#C4B5D9]'
                                    }`}
                                  >
                                    {completed ? (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#D8B4FE]" />
                                    )}
                                  </div>
                                  {idx < ORDER_TRACKING_STEPS.length - 1 && (
                                    <div
                                      className={`w-0.5 h-4 mt-0.5 ${
                                        activeStepIdx > idx
                                          ? 'bg-[#86EFAC]'
                                          : 'bg-[#EFE2F5]'
                                      }`}
                                    />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-1 pb-1">
                                  <span
                                    className={`text-xs font-semibold ${
                                      completed
                                        ? 'text-[#1F122B]'
                                        : 'text-[#8E7C9E]'
                                    }`}
                                  >
                                    {step}
                                    {isCurrent && (
                                      <span className="ml-1.5 text-[10px] font-bold text-[#DB2777]">
                                        (Current)
                                      </span>
                                    )}
                                  </span>
                                  {shownDate && (
                                    <span className="font-mono-num text-[11px] font-medium text-[#6B5B7B]">
                                      {shownDate}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Courier / Tracking ID / Dispatch Note */}
                    {(order.courierPartner ||
                      order.trackingId ||
                      order.dispatchNote) && (
                      <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF5FF] p-3.5 space-y-2 text-xs">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                          Shipment &amp; Dispatch Details
                        </div>
                        {order.courierPartner && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#5B4B6B]">Courier Partner</span>
                            <span className="font-bold text-[#1F122B]">
                              {order.courierPartner}
                            </span>
                          </div>
                        )}
                        {order.trackingId && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[#5B4B6B]">Parcel Tracking Code</span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-num font-bold text-[#6D28D9]">
                                {order.trackingId}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyTracking(
                                    order.id,
                                    order.trackingId!
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-[#D8B4FE] bg-white px-2 py-0.5 text-[10px] font-bold text-[#6D28D9] hover:bg-[#F3E8FF] cursor-pointer"
                              >
                                {copiedTrackingId === order.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-[#15803D]" />
                                    <span className="text-[#15803D]">Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                              {courierLink && (
                                <a
                                  href={courierLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-[#D8B4FE] bg-white px-2 py-0.5 text-[10px] font-bold text-[#7E22CE] hover:bg-[#F3E8FF]"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Courier</span>
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                        {order.dispatchNote && (
                          <div className="rounded-xl border border-[#EFE2F5] bg-white px-3 py-2 text-[11px] text-[#4A3B59]">
                            <span className="font-bold text-[#6D28D9]">Note: </span>
                            {order.dispatchNote}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Product / Order Items Summary */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5B7B]">
                        Items ({order.items.length})
                      </div>
                      <div className="space-y-1.5">
                        {order.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center gap-2.5 rounded-xl border border-[#F4ECF8] bg-[#FDF9FC] p-2.5 text-xs"
                          >
                            <div className="w-11 h-11 rounded-lg border border-[#EFE2F5] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                              {item.imageDataUrl ? (
                                <img
                                  src={getOptimizedMediaUrl(
                                    item.imageDataUrl,
                                    'image'
                                  )}
                                  alt={item.productName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover block"
                                />
                              ) : (
                                <ShoppingBag className="w-4 h-4 text-[#C084FC]" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-[#1F122B] truncate">
                                {item.productName}
                              </div>
                              <div className="text-[11px] text-[#5B4B6B] font-mono-num">
                                Qty: {item.quantity}
                                {item.productSize ? ` · Size: ${item.productSize}` : ''}
                                {item.productColor ? ` · ${item.productColor}` : ''}
                              </div>
                            </div>
                            <div className="font-mono-num font-bold text-[#1F122B] shrink-0">
                              {formatCurrency(item.lineTotal, currencySymbol)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
