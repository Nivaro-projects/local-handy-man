import React, { useState, useEffect } from 'react';
import { customerService } from '../services/customerService';
import { bookingService } from '../services/bookingService';
import { Tilt3D } from './ui/Tilt3D';
import { CustomerProfile, BookingRecord, BookingStatus } from '../types';

interface MyBookingsPreviewProps {
  onOpenCustomerAuth: () => void;
  onOpenCustomerDashboard: () => void;
}

const STATUS_LABEL: Partial<Record<BookingStatus, string>> = {
  New: 'Request received',
  Contacted: 'Contacted',
  Assigned: 'Technician assigned',
  Accepted: 'Technician assigned',
  'In Progress': 'Work in progress',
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

  // Ask the database too: this browser may not have the bookings yet.
  useEffect(() => {
    if (customer?.id) {
      bookingService.fetchBookingsForCustomer(customer.id, customer.id).catch(() => {});
    }
  }, [customer?.id]);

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
    <section id="my-bookings" className="bg-surface-subtle">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        {customer && bookings.length > 0 ? (
          <>
            <div className="flex items-end justify-between gap-6 mb-6">
              <h2 className="text-[28px] md:text-4xl font-semibold text-ink leading-tight">Your bookings</h2>
              <button
                type="button"
                onClick={onOpenCustomerDashboard}
                className="h-11 px-5 rounded-lg border border-hairline bg-surface text-base font-semibold text-ink hover:border-ink transition-colors cursor-pointer shrink-0"
              >
                See all
              </button>
            </div>
            <Tilt3D maxTilt={4}>
            <ul className="rounded-3xl bg-surface divide-y divide-hairline px-5 sm:px-8">
              {bookings.slice(0, 3).map((booking) => (
                <li key={booking.id} className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-lg font-medium text-ink">{booking.serviceCategory}</p>
                    <p className="text-base text-ink-secondary">
                      {booking.timeSlot === 'We will call you'
                        ? 'We will call to agree the time'
                        : `${booking.preferredDate}, ${booking.timeSlot.split(' ')[0]}`}
                      , {booking.neighborhood}
                    </p>
                    {booking.assignedTechnicianName && (
                      <p className="text-base text-ink-secondary">
                        Technician: {booking.assignedTechnicianName}
                        {booking.assignedTechnicianPhone ? ` (${booking.assignedTechnicianPhone})` : ''}
                      </p>
                    )}
                  </div>
                  <p className="text-base font-semibold text-ink">{STATUS_LABEL[booking.status] ?? booking.status}</p>
                </li>
              ))}
            </ul>
            </Tilt3D>
          </>
        ) : (
          <Tilt3D maxTilt={5}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <h2 className="text-2xl md:text-3xl font-semibold text-ink leading-tight">
                {customer ? 'You have no bookings yet' : 'Already booked with us?'}
              </h2>
              <p className="mt-1.5 text-lg text-ink-secondary">
                {customer
                  ? 'Your repairs and their progress will show here.'
                  : 'Log in with your mobile number to see your visit and technician.'}
              </p>
            </div>
            {customer ? (
              <a
                href="/book"
                className="inline-flex items-center justify-center h-12 px-6 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors shrink-0"
              >
                Book now
              </a>
            ) : (
              <button
                type="button"
                onClick={onOpenCustomerAuth}
                className="h-12 px-6 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer shrink-0"
              >
                Log in
              </button>
            )}
          </div>
          </Tilt3D>
        )}
      </div>
    </section>
  );
};
