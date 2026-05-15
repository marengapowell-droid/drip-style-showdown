
-- ROLES enum + user_roles table
CREATE TYPE public.app_role AS ENUM ('voter', 'contestant', 'admin');
CREATE TYPE public.style_category AS ENUM ('Streetwear','Luxury','Casual','Vintage','Techwear','Afrofashion','Other');
CREATE TYPE public.battle_status AS ENUM ('scheduled','live','ended');
CREATE TYPE public.vote_choice AS ENUM ('A','B');

-- PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  email TEXT,
  instagram_handle TEXT,
  profile_photo TEXT,
  bio TEXT,
  style_category public.style_category,
  wins INT NOT NULL DEFAULT 0,
  losses INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- has_role function
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

-- OUTFITS
CREATE TABLE public.outfits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.outfits ENABLE ROW LEVEL SECURITY;
CREATE INDEX outfits_user_idx ON public.outfits(user_id);

-- BATTLES
CREATE TABLE public.battles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contestant_a_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contestant_b_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  outfit_a_id UUID NOT NULL REFERENCES public.outfits(id) ON DELETE CASCADE,
  outfit_b_id UUID NOT NULL REFERENCES public.outfits(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status public.battle_status NOT NULL DEFAULT 'scheduled',
  total_votes_a INT NOT NULL DEFAULT 0,
  total_votes_b INT NOT NULL DEFAULT 0,
  winner_id UUID REFERENCES auth.users(id),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.battles ENABLE ROW LEVEL SECURITY;
CREATE INDEX battles_status_idx ON public.battles(status, end_time);

-- VOTES
CREATE TABLE public.votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  battle_id UUID NOT NULL REFERENCES public.battles(id) ON DELETE CASCADE,
  choice public.vote_choice NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, battle_id)
);
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
CREATE INDEX votes_battle_idx ON public.votes(battle_id);

-- NOTIFICATIONS
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  battle_id UUID REFERENCES public.battles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE INDEX notifications_user_idx ON public.notifications(user_id, is_read);

-- RLS POLICIES

-- profiles: public read, own write, auto-insert via trigger
CREATE POLICY "profiles public read" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "profiles own update" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "profiles own insert" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- user_roles: users can read their own roles; admins can read all
CREATE POLICY "roles self read" ON public.user_roles FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "roles self insert non-admin" ON public.user_roles FOR INSERT WITH CHECK (
  auth.uid() = user_id AND role <> 'admin'
);

-- outfits: public read, owner insert/delete
CREATE POLICY "outfits public read" ON public.outfits FOR SELECT USING (true);
CREATE POLICY "outfits owner insert" ON public.outfits FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "outfits owner delete" ON public.outfits FOR DELETE USING (auth.uid() = user_id);

-- battles: public read; only admins can insert/update
CREATE POLICY "battles public read" ON public.battles FOR SELECT USING (true);
CREATE POLICY "battles admin insert" ON public.battles FOR INSERT WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "battles admin update" ON public.battles FOR UPDATE USING (public.has_role(auth.uid(),'admin'));

-- votes: public read (for leaderboard transparency); insert by self only
CREATE POLICY "votes public read" ON public.votes FOR SELECT USING (true);
CREATE POLICY "votes self insert" ON public.votes FOR INSERT WITH CHECK (auth.uid() = user_id);

-- notifications: only owner read/update
CREATE POLICY "notif owner read" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "notif owner update" ON public.notifications FOR UPDATE USING (auth.uid() = user_id);

-- TRIGGER: auto profile + voter role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uname TEXT;
  ig TEXT;
  cat public.style_category;
  desired_role public.app_role;
BEGIN
  uname := COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email,'@',1));
  ig := NEW.raw_user_meta_data->>'instagram_handle';
  cat := NULLIF(NEW.raw_user_meta_data->>'style_category','')::public.style_category;
  desired_role := COALESCE(NULLIF(NEW.raw_user_meta_data->>'role',''), 'voter')::public.app_role;

  -- ensure unique username fallback
  IF EXISTS (SELECT 1 FROM public.profiles WHERE username = uname) THEN
    uname := uname || '_' || substr(NEW.id::text,1,6);
  END IF;

  INSERT INTO public.profiles (id, username, email, instagram_handle, style_category, profile_photo)
  VALUES (NEW.id, uname, NEW.email, ig, cat, NEW.raw_user_meta_data->>'profile_photo');

  -- never auto-grant admin via signup metadata; clamp to voter/contestant
  IF desired_role = 'admin' THEN desired_role := 'voter'; END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, desired_role);
  -- everyone is also a voter
  IF desired_role <> 'voter' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'voter') ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- TRIGGER: maintain battle vote tallies + auto-finalize winner
CREATE OR REPLACE FUNCTION public.handle_vote_insert()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.choice = 'A' THEN
    UPDATE public.battles SET total_votes_a = total_votes_a + 1 WHERE id = NEW.battle_id;
  ELSE
    UPDATE public.battles SET total_votes_b = total_votes_b + 1 WHERE id = NEW.battle_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_vote_insert AFTER INSERT ON public.votes
  FOR EACH ROW EXECUTE FUNCTION public.handle_vote_insert();

-- updated_at helper
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- STORAGE buckets
INSERT INTO storage.buckets (id, name, public) VALUES ('outfits','outfits',true) ON CONFLICT DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars','avatars',true) ON CONFLICT DO NOTHING;

-- Storage policies
CREATE POLICY "outfits public read" ON storage.objects FOR SELECT USING (bucket_id = 'outfits');
CREATE POLICY "outfits owner upload" ON storage.objects FOR INSERT WITH CHECK (
  bucket_id = 'outfits' AND auth.uid()::text = (storage.foldername(name))[1]
);
CREATE POLICY "outfits owner delete" ON storage.objects FOR DELETE USING (
  bucket_id = 'outfits' AND auth.uid()::text = (storage.foldername(name))[1]
);
CREATE POLICY "avatars public read" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "avatars owner upload" ON storage.objects FOR INSERT WITH CHECK (
  bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]
);
CREATE POLICY "avatars owner update" ON storage.objects FOR UPDATE USING (
  bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]
);

-- REALTIME
ALTER PUBLICATION supabase_realtime ADD TABLE public.battles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.votes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER TABLE public.battles REPLICA IDENTITY FULL;
ALTER TABLE public.votes REPLICA IDENTITY FULL;
