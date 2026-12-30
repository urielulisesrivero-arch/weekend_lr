-- The photos now go at the top of the home page, where they look larger. HOME_PHOTO in the page has
-- the same limit.
update storage.buckets set file_size_limit = 409600 where id = 'home';
