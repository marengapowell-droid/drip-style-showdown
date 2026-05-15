
ALTER TABLE public.battles
  ADD CONSTRAINT battles_contestant_a_profile_fkey FOREIGN KEY (contestant_a_id) REFERENCES public.profiles(id) ON DELETE CASCADE,
  ADD CONSTRAINT battles_contestant_b_profile_fkey FOREIGN KEY (contestant_b_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.outfits
  ADD CONSTRAINT outfits_user_profile_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
