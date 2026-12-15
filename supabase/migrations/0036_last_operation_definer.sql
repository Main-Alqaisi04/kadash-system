-- last_operation joins the receiver's holder, which RLS hides from the sender (a keeper cannot see a driver's holder row).
-- Security definer, but it only ever reads transfers created by the caller (auth.uid()).
alter function public.last_operation() security definer;
