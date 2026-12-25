-- Self-check for 20261226_bill_approval.sql. Runs against a throwaway database:
--   psql -d test -f bill_approval_stub.sql -f ../migrations/20261226_bill_approval.sql -f bill_approval_checks.sql
-- Every check raises if it fails; the last line prints ALL BILL CHECKS PASSED.
\set ON_ERROR_STOP 1
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-0000000000c1'), ('00000000-0000-0000-0000-0000000000c2'), ('00000000-0000-0000-0000-0000000000a1');
INSERT INTO public.technicians (id, auth_user_id) VALUES ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1');
INSERT INTO public.bookings (id, customer_id, service_category, status, assigned_technician_id)
VALUES ('NV-1', '00000000-0000-0000-0000-0000000000c1', 'Electrical', 'In Progress', '00000000-0000-0000-0000-0000000000e1'),
       ('NV-2', '00000000-0000-0000-0000-0000000000c1', 'Plumbing', 'In Progress', '00000000-0000-0000-0000-0000000000e1');

CREATE FUNCTION pg_temp.act_as(p_uid text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', p_uid, false), set_config('request.jwt.claim.role', 'authenticated', false) $$;
CREATE FUNCTION pg_temp.fails(p_sql text, p_expect text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%' || p_expect || '%' THEN RAISE EXCEPTION 'expected % from [%], got %', p_expect, p_sql, SQLERRM; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'expected [%] to fail with %', p_sql, p_expect;
END $$;
CREATE FUNCTION pg_temp.expect(p_ok boolean, p_what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'check failed: %', p_what; END IF; END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO authenticated;

SET ROLE authenticated;

-- Technician: cannot finish a job directly any more, even with the old one-step call.
SELECT pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
SELECT pg_temp.fails($$UPDATE public.bookings SET status = 'Completed', final_bill_amount = 500 WHERE id = 'NV-1'$$, 'bill can only be set');
SELECT pg_temp.fails($$UPDATE public.bookings SET status = 'Completed' WHERE id = 'NV-1'$$, 'invalid technician status transition');
SELECT public.complete_job('NV-2', 300, 'UPI');
SELECT pg_temp.expect((SELECT status = 'Awaiting Approval' FROM public.bookings WHERE id = 'NV-2'), 'old complete_job only sends the bill');
SELECT pg_temp.fails($$SELECT public.propose_bill('NV-1', 0)$$, 'BAD_AMOUNT');
SELECT public.propose_bill('NV-1', 750.505);
SELECT pg_temp.expect((SELECT status = 'Awaiting Approval' AND final_bill_amount = 750.51 FROM public.bookings WHERE id = 'NV-1'), 'bill sent and rounded');
SELECT pg_temp.expect(NOT EXISTS (SELECT 1 FROM public.commissions WHERE booking_id = 'NV-1'), 'no commission before approval');
SELECT pg_temp.fails($$UPDATE public.bookings SET final_bill_amount = 9000 WHERE id = 'NV-1'$$, 'bill can only be set');
SELECT pg_temp.fails($$SELECT public.record_payment('NV-1', 'UPI')$$, 'NOT_YOUR_JOB');

-- Another customer cannot approve or question someone else's bill.
SELECT pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
SELECT pg_temp.fails($$SELECT public.approve_bill('NV-1', 750.51)$$, 'BILL_CHANGED');
SELECT pg_temp.fails($$SELECT public.dispute_bill('NV-1', 'not mine')$$, 'BILL_CHANGED');

-- The customer cannot skip the RPC, and must approve the exact amount shown.
SELECT pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
SELECT pg_temp.fails($$UPDATE public.bookings SET status = 'Completed' WHERE id = 'NV-1'$$, 'approve or question the bill');
SELECT pg_temp.fails($$UPDATE public.bookings SET final_bill_amount = 1 WHERE id = 'NV-1'$$, 'cannot modify final bill');
SELECT pg_temp.fails($$SELECT public.approve_bill('NV-1', 700)$$, 'BILL_CHANGED');

-- Dispute: back to the technician, bill cleared, reason kept.
SELECT pg_temp.fails($$SELECT public.dispute_bill('NV-2', '  ')$$, 'BAD_REASON');
SELECT public.dispute_bill('NV-2', 'He quoted 200 before starting');
SELECT pg_temp.expect((SELECT status = 'In Progress' AND final_bill_amount IS NULL FROM public.bookings WHERE id = 'NV-2'), 'dispute returns the job');
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.booking_events WHERE booking_id = 'NV-2' AND to_status = 'In Progress'
  AND actor_role = 'customer' AND reason = 'He quoted 200 before starting' AND (metadata->>'disputed_bill')::numeric = 300), 'dispute reason logged');
SELECT pg_temp.expect(current_setting('nivaro.bill_action', true) IS DISTINCT FROM 'dispute', 'dispute flag does not linger');

-- Approve: job completes, commission is written once.
SELECT public.approve_bill('NV-1', 750.51);
SELECT pg_temp.expect((SELECT status = 'Completed' FROM public.bookings WHERE id = 'NV-1'), 'approval completes the job');
SELECT pg_temp.fails($$SELECT public.approve_bill('NV-1', 750.51)$$, 'BILL_CHANGED');
SELECT pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
SELECT pg_temp.expect((SELECT commission_amount = 75 AND technician_payout_amount = 675.51 FROM public.commissions WHERE booking_id = 'NV-1'), 'commission at 10%');

-- Payment: technician records it once; the customer and technician can both see it.
SELECT pg_temp.fails($$SELECT public.record_payment('NV-1', 'Card')$$, 'BAD_METHOD');
SELECT public.record_payment('NV-1', 'UPI');
SELECT pg_temp.fails($$SELECT public.record_payment('NV-1', 'Cash on Completion')$$, 'ALREADY_PAID');
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.payments WHERE booking_id = 'NV-1' AND amount = 750.51 AND payment_status = 'Paid'), 'technician sees one payment');
SELECT pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
SELECT pg_temp.expect((SELECT count(*) = 1 FROM public.payments WHERE booking_id = 'NV-1'), 'customer sees the payment');
SELECT pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
SELECT pg_temp.expect((SELECT count(*) = 0 FROM public.payments), 'other customers see nothing');

RESET ROLE;
SELECT 'ALL BILL CHECKS PASSED';
