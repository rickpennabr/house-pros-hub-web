-- Pro Billboard: videos are shrunk to 1080p in the browser and sent straight to storage with a
-- one-time signed link. Raise the bucket's per-file limit from 25MB to 50MB (30 seconds of 1080p,
-- or an original clip that a browser could not shrink). Photos stay capped at 5MB by the API.
UPDATE storage.buckets
SET file_size_limit = 52428800
WHERE id = 'pro-billboard';
