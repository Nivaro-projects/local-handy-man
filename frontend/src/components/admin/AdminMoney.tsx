import React, { useState } from 'react';
import { commissionService, type LedgerRow } from '../../services/commissionService';
import { AuthNote } from '../auth/AuthFields';
import { Popup } from '../ui/Popup';
import { Panel, quietButton } from './parts';

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const AdminMoney: React.FC<{ ledger: LedgerRow[]; error: string; onChanged: () => Promise<void> }> = ({ ledger, error, onChanged }) => {
  const [asking, setAsking] = useState<LedgerRow | null>(null);
  const [failed, setFailed] = useState('');
  const due = ledger.filter((r) => r.status === 'Due').reduce((sum, r) => sum + r.commission_amount, 0);
  const billed = ledger.reduce((sum, r) => sum + r.customer_bill_amount, 0);

  const collect = async (row: LedgerRow) => {
    setAsking(null);
    setFailed('');
    try {
      await commissionService.collect(row.id);
      await onChanged();
    } catch (err) {
      setFailed((err as Error).message);
    }
  };

  return (
    <Panel title="Commission" note={`Technicians owe Nivaro ${rupees(due)}. Customers have paid them ${rupees(billed)} in all.`}>
      {(error || failed) && <AuthNote tone="error" className="mb-4">{failed || error}</AuthNote>}
      {!ledger.length && !error && (
        <p className="text-lg text-ink-secondary">Nothing here yet. A record appears by itself when a technician finishes a job and enters the bill.</p>
      )}
      <ul>
        {ledger.map((r) => (
          <li key={r.id} className="py-5 border-b border-hairline last:border-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-lg font-semibold">{rupees(r.commission_amount)} from {r.technician?.full_name ?? 'a removed technician'}</p>
              <p className="text-base text-ink-secondary">
                Job {r.booking_id}, bill {rupees(r.customer_bill_amount)}, {new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </p>
            </div>
            {r.status === 'Due'
              ? <button type="button" className={quietButton} onClick={() => setAsking(r)}>Mark as collected</button>
              : <span className="text-base text-ink-secondary">Collected</span>}
          </li>
        ))}
      </ul>
      <Popup
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={`Got ${rupees(asking?.commission_amount ?? 0)}?`}
        text={`Only confirm once ${asking?.technician?.full_name ?? 'the technician'} has paid you.`}
      >
        <button type="button" className="font-semibold" onClick={() => asking && void collect(asking)}>Yes, collected</button>
        <button type="button" onClick={() => setAsking(null)}>Cancel</button>
      </Popup>
    </Panel>
  );
};
