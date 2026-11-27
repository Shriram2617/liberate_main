/*
# Storage policies for case-documents bucket

## Purpose
Creates RLS policies on storage.objects so authenticated users can manage
files in the private 'case-documents' bucket. Files are scoped to the
uploading user.

## Security
- Only authenticated users can insert/select/update/delete objects.
- Users can only access their own files (path starts with their user id).
- Bucket is private (not publicly readable).
*/

-- Storage policies for case-documents bucket
-- File paths: {user_id}/{case_id}/{filename}

DROP POLICY IF EXISTS "Users can upload own case documents" ON storage.objects;
CREATE POLICY "Users can upload own case documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'case-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Users can read own case documents" ON storage.objects;
CREATE POLICY "Users can read own case documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'case-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Users can update own case documents" ON storage.objects;
CREATE POLICY "Users can update own case documents"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'case-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'case-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Users can delete own case documents" ON storage.objects;
CREATE POLICY "Users can delete own case documents"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'case-documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);
