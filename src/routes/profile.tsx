import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Upload, Trash2, Instagram } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { becomeContestant } from "@/lib/admin.functions";

export const Route = createFileRoute("/profile")({ component: ProfilePage });

const CATS = ["Streetwear","Luxury","Casual","Vintage","Techwear","Afrofashion","Other"] as const;

interface Profile {
  id: string; username: string; bio: string | null; instagram_handle: string | null;
  profile_photo: string | null; style_category: string | null; wins: number; losses: number;
}
interface Outfit { id: string; image_url: string; caption: string | null; }

function ProfilePage() {
  const { user, loading, isContestant, refreshRoles } = useAuth();
  const nav = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const avatarRef = useRef<HTMLInputElement>(null);
  const [caption, setCaption] = useState("");
  const becomeC = useServerFn(becomeContestant);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth" });
  }, [loading, user, nav]);

  const reload = async () => {
    if (!user) return;
    const [{ data: p }, { data: o }] = await Promise.all([
      supabase.from("profiles").select("id,username,bio,instagram_handle,profile_photo,style_category,wins,losses").eq("id", user.id).single(),
      supabase.from("outfits").select("id,image_url,caption").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);
    setProfile(p as Profile);
    setOutfits((o ?? []) as Outfit[]);
  };

  useEffect(() => { void reload(); }, [user]);

  if (!user || !profile) return <div className="mx-auto max-w-3xl px-4 py-16 text-center text-muted-foreground">Loading...</div>;

  const saveProfile = async () => {
    setSaving(true);
    const { error } = await supabase.from("profiles").update({
      bio: profile.bio, instagram_handle: profile.instagram_handle,
      style_category: (profile.style_category || null) as "Afrofashion" | "Casual" | "Luxury" | "Other" | "Streetwear" | "Techwear" | "Vintage" | null,
    }).eq("id", user.id);
    setSaving(false);
    if (error) toast.error(error.message); else toast.success("Profile saved");
  };

  const uploadAvatar = async (file: File) => {
    const path = `${user.id}/avatar-${Date.now()}.${file.name.split(".").pop()}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
    if (error) { toast.error(error.message); return; }
    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    await supabase.from("profiles").update({ profile_photo: pub.publicUrl }).eq("id", user.id);
    setProfile({ ...profile, profile_photo: pub.publicUrl });
    toast.success("Avatar updated");
  };

  const uploadOutfit = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) { toast.error("Max 10MB"); return; }
    const path = `${user.id}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("outfits").upload(path, file);
    if (error) { toast.error(error.message); return; }
    const { data: pub } = supabase.storage.from("outfits").getPublicUrl(path);
    const { error: e2 } = await supabase.from("outfits").insert({ user_id: user.id, image_url: pub.publicUrl, caption: caption || null });
    if (e2) { toast.error(e2.message); return; }
    setCaption("");
    toast.success("Outfit uploaded");
    void reload();
  };

  const deleteOutfit = async (id: string) => {
    const { error } = await supabase.from("outfits").delete().eq("id", id);
    if (error) toast.error(error.message); else void reload();
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 space-y-8">
      <section className="rounded-2xl bg-card border border-border p-6">
        <div className="flex items-center gap-4 flex-wrap">
          <button onClick={() => avatarRef.current?.click()} className="relative group">
            {profile.profile_photo
              ? <img src={profile.profile_photo} className="size-20 rounded-full object-cover" alt="" />
              : <div className="size-20 rounded-full bg-muted grid place-items-center font-display text-2xl">{profile.username[0]?.toUpperCase()}</div>}
            <span className="absolute inset-0 rounded-full bg-background/60 grid place-items-center text-xs opacity-0 group-hover:opacity-100">Change</span>
          </button>
          <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])} />
          <div className="flex-1">
            <h1 className="font-display text-3xl">@{profile.username}</h1>
            <Link to="/contestant/$username" params={{ username: profile.username }} className="text-xs text-neon underline">View public profile</Link>
          </div>
          <div className="flex gap-4 text-sm">
            <div><div className="font-display text-xl text-neon">{profile.wins}</div><div className="text-xs text-muted-foreground">Wins</div></div>
            <div><div className="font-display text-xl">{profile.losses}</div><div className="text-xs text-muted-foreground">Losses</div></div>
          </div>
        </div>

        <div className="mt-6 grid sm:grid-cols-2 gap-4">
          <div>
            <Label>Instagram <Instagram className="inline size-3" /></Label>
            <Input value={profile.instagram_handle ?? ""} onChange={(e) => setProfile({ ...profile, instagram_handle: e.target.value })} />
          </div>
          <div>
            <Label>Style Category</Label>
            <Select value={profile.style_category ?? ""} onValueChange={(v) => setProfile({ ...profile, style_category: v })}>
              <SelectTrigger><SelectValue placeholder="Pick a lane" /></SelectTrigger>
              <SelectContent>{CATS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>Bio</Label>
            <Textarea value={profile.bio ?? ""} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} rows={2} />
          </div>
        </div>
        <Button onClick={saveProfile} disabled={saving} className="mt-4 bg-neon text-background font-semibold">
          {saving ? "Saving..." : "Save Profile"}
        </Button>
      </section>

      {!isContestant && (
        <section className="rounded-2xl bg-gold/5 border border-gold/30 p-6 text-center">
          <p className="font-display text-xl">Become a Contestant</p>
          <p className="text-sm text-muted-foreground mt-1">Upload outfits and get drafted into battles.</p>
          <Button className="mt-3 bg-gold text-background font-semibold"
            onClick={async () => { await becomeC({}); await refreshRoles(); toast.success("You're a contestant now"); }}>
            Activate Contestant Mode
          </Button>
        </section>
      )}

      {isContestant && (
        <section className="rounded-2xl bg-card border border-border p-6">
          <h2 className="font-display text-2xl mb-3">Upload Outfit</h2>
          <Textarea value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption (optional)" rows={2} className="mb-3" />
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && uploadOutfit(e.target.files[0])} />
          <Button onClick={() => fileRef.current?.click()} className="bg-neon text-background gap-2"><Upload className="size-4" />Choose Image</Button>

          <h3 className="font-display text-xl mt-6 mb-2">Your Outfits ({outfits.length})</h3>
          {outfits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No outfits yet. Upload your first fit above.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {outfits.map((o) => (
                <div key={o.id} className="relative aspect-square rounded-lg overflow-hidden border border-border group">
                  <img src={o.image_url} alt="" className="w-full h-full object-cover" />
                  <button onClick={() => deleteOutfit(o.id)}
                    className="absolute top-1 right-1 size-7 grid place-items-center rounded-full bg-background/80 opacity-0 group-hover:opacity-100">
                    <Trash2 className="size-3 text-destructive" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
