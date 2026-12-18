-- 0002: give the owning column a default, so an insert that omits user_id is still correct.
-- The RLS policies check user_id = auth.uid(); with this default an insert can leave the
-- column out and still satisfy the check. Safe to run more than once.
alter table public.samples  alter column user_id set default auth.uid();
alter table public.notebook alter column user_id set default auth.uid();
