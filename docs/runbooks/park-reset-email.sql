-- Pause reset intake and stop all reset scanners and email senders first.
-- Keep delivery evidence in place while the previous sender is running.
UPDATE notifications
SET lease_expires_at = 'infinity'::timestamptz
WHERE kind = 'reset_password'
  AND status IN ('pending', 'claimed', 'reconcile');
