-- AjoPay: private bucket for payment screenshots and expense receipts.
--
-- Path: <group_id>/<user_id | 'guest'>/<file>
--   members upload into their own folder of a group they belong to;
--   guest files are uploaded by the guest-contribute edge function with the service role (bypasses RLS).
-- Files are never replaced or deleted by clients (no update/delete policies): a receipt is evidence.
-- Size and type limits are enforced by the Storage API from the bucket settings below.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Upload: exactly <group>/<me>/<file>, into a group I am an active member of.
create policy receipts_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'receipts'
  and array_length(storage.foldername(name), 1) = 2
  and (storage.foldername(name))[2] = auth.uid()::text
  and public.is_group_member(public._try_uuid((storage.foldername(name))[1])));

-- Read: my own uploads, anything in a group I manage, or the file of an attachment I can see
-- (the attachments policy follows the transaction's, so a peer-to-peer payee sees the payer's screenshot).
create policy receipts_select on storage.objects for select to authenticated using (
  bucket_id = 'receipts'
  and (
    (storage.foldername(name))[2] = auth.uid()::text
    or public.can_manage_group(public._try_uuid((storage.foldername(name))[1]))
    or exists (select 1 from public.attachments a where a.storage_key = objects.name)));
