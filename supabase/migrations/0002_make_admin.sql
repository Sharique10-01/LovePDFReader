-- Run AFTER creating the master user in Dashboard -> Authentication -> Users -> Add user.
-- Replace the email below with the master user's email.
update public.profiles set role = 'admin' where email = 'ray7us@gmail.com';
