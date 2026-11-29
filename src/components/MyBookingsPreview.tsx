import React, { useState, useEffect } from 'react';
import { customerService } from '../services/customerService';
import { bookingService } from '../services/bookingService';
import { CustomerProfile, BookingRecord, BookingStatus } from '../types';

interface MyBookingsPreviewProps {
  onOpenCustomerAuth: () => void;
  onOpenCustomerDashboard: () => void;
}

// Accessible Status Badges with dedicated minimal borders (not relying on color alone)
const renderStatusBadge = (status: BookingStatus) => {
  switch (status) {
    case 'New':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-[#F5F5F7] text-[#1D1D1F] border border-black/[0.08]">
          <span className="w-2 h-2 rounded-full bg-[#1D1D1F]" />
          <span>New Request</span>
        </span>
      );
    case 'Contacted':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#D2D2D7]/30">
          <span className="w-2 h-2 rounded-full bg-[#1D1D1F]" />
          <span>Contacted</span>
        </span>
      );
    case 'Assigned':
    case 'Accepted':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-[#1D1D1F] text-[#0071E3] border border-[#D2D2D7]">
          <span className="w-2 h-2 rounded-full bg-[#0071E3]" />
          <span>Technician Assigned</span>
        </span>
      );
    case 'In Progress':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-[#0071E3] text-[#1D1D1F] border-2 border-[#D2D2D7]">
          <span className="w-2 h-2 rounded-full bg-[#1D1D1F]" />
          <span>In Progress</span>
        </span>
      );
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-white text-[#1D1D1F] border border-[#D2D2D7]/30">
          <span className="w-2 h-2 rounded-full bg-[#2D6A3A]" />
          <span>Completed</span>
        </span>
      );
    case 'Cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-white text-[#8F1D2C] border border-[#8F1D2C]">
          <span className="w-2 h-2 rounded-full bg-[#8F1D2C]" />
          <span>Cancelled</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-[#F5F5F7] text-[#1D1D1F] border border-black/[0.06]">
          <span>{status}</span>
        </span>
      );
  }
};

export const MyBookingsPreview: React.FC<MyBookingsPreviewProps> = ({
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
}) => {
  const [customer, setCustomer] = useState<CustomerProfile | null>(() => {
    return customerService.getCurrentCustomer();
  });
  const [bookings, setBookings] = useState<BookingRecord[]>([]);

  useEffect(() => {
    const unsubCustomer = customerService.subscribe((c) => {
      setCustomer(c ? { ...c } : null);
    });
    return () => unsubCustomer();
  }, []);

  useEffect(() => {
    const refresh = () => {
      const cur = customerService.getCurrentCustomer();
      if (cur) {
        try {
          const list = bookingService.getBookingsForCustomer(cur.id, cur.id);
          setBookings(list);
        } catch {
          setBookings([]);
        }
      } else {
        setBookings([]);
      }
    };

    refresh();
    const unsubBookings = bookingService.subscribe(() => {
      refresh();
    });
    return () => unsubBookings();
  }, [customer]);

  return (
    <section id="my-bookings" className="py-16 md:py-20 bg-[#F5F5F7] border-b border-black/[0.06]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6E6E73] mb-3">
            Customer portal
          </p>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#1D1D1F] mb-3">
            My bookings
          </h2>
          <p className="text-sm sm:text-base text-[#86868B] leading-relaxed">
            Track active repair requests and review service history for your home.
          </p>
        </div>

        {/* Content Box */}
        <div className="max-w-3xl">
          {customer ? (
            /* Logged-in Customer View */
            <div className="border border-black/[0.06] bg-white p-6 sm:p-8 text-left">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-5 border-b border-black/[0.06] gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#1D1D1F] border border-[#D2D2D7] flex items-center justify-center text-[#0071E3] text-xs font-semibold">
                    {customer.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#1D1D1F]">
                      Logged in as {customer.fullName}
                    </h3>
                    <p className="text-xs text-[#86868B]">{customer.phoneNumber}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenCustomerDashboard}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F] underline decoration-gold decoration-2 underline-offset-2 hover:text-[#1D1D1F]/80 underline cursor-pointer transition-colors"
                >
                  <span>Open Full Dashboard</span>
                  <span>&rarr;</span>
                </button>
              </div>

              {bookings.length > 0 ? (
                /* Compact Active/Recent Bookings List */
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Active &amp; recent requests ({bookings.length})
                  </p>

                  <div className="mt-2 border-t border-black/[0.06] divide-y divide-slate-200">
                    {bookings.slice(0, 3).map((booking) => (
                      <div
                        key={booking.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#1D1D1F]">
                              {booking.id}
                            </span>
                            <span className="text-xs font-medium text-[#86868B]">&bull;</span>
                            <span className="text-xs font-semibold text-[#1D1D1F]">
                              {booking.serviceCategory}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#86868B]">
                            <span>Date: {booking.preferredDate}</span>
                            <span>&bull;</span>
                            <span>Slot: {booking.timeSlot.split(' ')[0]}</span>
                            <span>&bull;</span>
                            <span>Area: {booking.neighborhood}</span>
                          </div>

                          {booking.assignedTechnicianName && (
                            <p className="text-[11px] text-[#1D1D1F] font-medium pt-1">
                              Assigned: {booking.assignedTechnicianName} {booking.assignedTechnicianPhone ? `(${booking.assignedTechnicianPhone})` : ''}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center sm:flex-col items-end gap-2 shrink-0">
                          {renderStatusBadge(booking.status)}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={onOpenCustomerDashboard}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D1D1F] hover:bg-[#1D1D1F]-raised text-white font-semibold text-xs sm:text-sm shadow-sm transition-colors min-h-[40px] cursor-pointer"
                    >
                      <span>Manage All Bookings</span>
                    </button>

                    <a
                      href="#booking"
                      className="text-xs font-semibold text-[#1D1D1F] underline decoration-gold decoration-2 underline-offset-2 hover:text-[#1D1D1F]/80"
                    >
                      + Book another repair
                    </a>
                  </div>
                </div>
              ) : (
                /* No bookings yet state */
                <div className="text-center py-6">
                  <h4 className="text-sm font-semibold text-[#1D1D1F] mb-1">
                    No active bookings found
                  </h4>
                  <p className="text-xs text-[#86868B] max-w-sm mx-auto mb-4">
                    You haven&apos;t submitted any service requests yet. Book electrical or plumbing repair for your home below.
                  </p>
                  <a
                    href="#booking"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D1D1F] hover:bg-[#1D1D1F]-raised text-white font-semibold text-xs sm:text-sm shadow-sm transition-colors min-h-[40px]"
                  >
                    <span>Book a Service</span>
                  </a>
                </div>
              )}
            </div>
          ) : (
            /* Logged-out Visitor Prompt */
            <div className="border border-black/[0.06] bg-white p-8 text-center">
              <h3 className="text-lg font-semibold text-[#1D1D1F] mb-2">
                Have an existing booking?
              </h3>
              <p className="text-sm text-[#86868B] max-w-md mx-auto mb-6">
                Sign in with your mobile number to view active bookings and service history.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onOpenCustomerAuth}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#1D1D1F] hover:bg-[#1D1D1F]-raised text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer min-h-[44px]"
                >
                  <span>Sign In</span>
                </button>
                <a
                  href="#booking"
                  className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-white text-[#1D1D1F] border border-black/[0.12] font-semibold text-sm hover:bg-[#F5F5F7] hover:border-[#D2D2D7]/40 transition-colors min-h-[44px]"
                >
                  Book New Service
                </a>
              </div>
            </div>
          )}
        </div>

      </div>
    </section>
  );
};






