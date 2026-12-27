-- Migration: support technician 'Blocked' status
ALTER TABLE public.technicians DROP CONSTRAINT IF EXISTS technicians_status_check;
ALTER TABLE public.technicians ADD CONSTRAINT technicians_status_check
  CHECK (status IN ('Pending Approval', 'Approved', 'Rejected', 'Blocked'));
