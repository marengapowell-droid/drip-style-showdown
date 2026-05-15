import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Instagram, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/contestant/$username")({
  component: ContestantPage,
});

interface Profile {
  id: string; username: string; instagram_handle: string | null; profile_photo: string | null;
  bio: string | null; style_category: string | null; wins: number; losses: number;
}
interface Outfit { id: string; image_url: string; caption: string | null; created_at: string; }
interface BattleHist { id: string; status: string; end_time: string; winner_id: string | null;
  contestant_a_id: string; contestant_b_id: string;
  outfit_a: { image_url: string } | null; outfit_b: { image_url: string } | null; }

function ContestantPage() {
  const { username } = Route.useParams();
  const [p, setP] = useState<Profile | null>(null);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [history, setHistory] = useState<BattleHist[]>([]);

  useEffect(() => {
    (async () => {
      const { data: prof } = await supabase.from("profiles")
        .select("id,username,instagram_handle,profile_photo,bio,style_category,wins,losses")
        .eq("username", username).maybeSingle();
      setP((prof as Profile) ?? null);
      if (!prof) return;
      const [{ data: o }, { data: bh }] = await Promise.all([
        supabase.from("outfits").select("id,image_url,caption,created_at").eq("user_id", prof.id).order("created_at", { ascending: false }),
        supabase.from("battles").select("id,status,end_time,winner_id,contestant_a_id,contestant_b_id, outfit_a:outfits!battles_outfit_a_id_fkey(image_url), outfit_b:outfits!battles_outfit_b_id_fkey(image_url)").or(`contestant_a_id.eq.${prof.id},contestant_b_id.eq.${prof.id}`).order("end_time", { ascending: false }).limit(10),
      ]);
      setOutfits((o ?? []) as Outfit[]);
      setHistory((bh ?? []) as unknown as BattleHist[]);
    })();
  }, [username]);

  if (!p) return <div className="mx-auto max-w-3xl px-4 py-16 text-center text-muted-foreground">Loading...</div>;
  const total = p.wins + p.losses;
  const rate = total === 0 ? 0 : Math.round((p.wins / total) * 100);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="rounded-2xl bg-card border border-border p-6 flex items-center gap-4 flex-wrap">
        {p.profile_photo
          ? <img src={p.profile_photo} className="size-20 rounded-full object-cover" alt="" />
          : <div className="size-20 rounded-full bg-muted grid place-items-center font-display text-2xl">{p.username[0]?.toUpperCase()}</div>}
        <div className="flex-1 min-w-[180px]">
          <h1 className="font-display text-3xl">@{p.username}</h1>
          {p.instagram_handle && <p className="text-sm text-muted-foreground flex items-center gap-1"><Instagram className="size-3" />{p.instagram_handle}</p>}
          {p.style_category && <span className="inline-block mt-1 text-xs rounded-full bg-neon/10 text-neon px-2 py-0.5">{p.style_category}</span>}
          {p.bio && <p className="text-sm mt-2">{p.bio}</p>}
        </div>
        <div className="flex gap-4 text-center">
          <Stat label="Wins" v={p.wins} />
          <Stat label="Losses" v={p.losses} />
          <Stat label="Win %" v={`${rate}%`} accent />
        </div>
        <Button variant="outline" size="sm" className="gap-2"
          onClick={() => { void navigator.clipboard.writeText(window.location.href); toast.success("Profile link copied"); }}>
          <Share2 className="size-4" />Share
        </Button>
      </div>

      <h2 className="font-display text-2xl mt-8 mb-3">Outfits</h2>
      {outfits.length === 0 ? (
        <p className="text-sm text-muted-foreground">No outfits uploaded yet.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {outfits.map((o) => (
            <div key={o.id} className="aspect-square rounded-lg bg-card overflow-hidden border border-border">
              <img src={o.image_url} alt="" className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
      )}

      <h2 className="font-display text-2xl mt-8 mb-3">Battle History</h2>
      {history.length === 0 ? (
        <p className="text-sm text-muted-foreground">No battles yet.</p>
      ) : (
        <div className="space-y-2">
          {history.map((h) => {
            const isA = h.contestant_a_id === p.id;
            const won = h.winner_id === p.id;
            const isEnded = h.status === "ended";
            return (
              <Link key={h.id} to="/battle/$id" params={{ id: h.id }}
                className="flex items-center gap-3 rounded-lg bg-card border border-border p-2 hover:border-neon">
                <div className="size-12 bg-muted rounded overflow-hidden">
                  {(isA ? h.outfit_a : h.outfit_b)?.image_url && <img src={(isA ? h.outfit_a : h.outfit_b)!.image_url} className="w-full h-full object-cover" alt="" />}
                </div>
                <span className="font-display">VS</span>
                <div className="size-12 bg-muted rounded overflow-hidden">
                  {(isA ? h.outfit_b : h.outfit_a)?.image_url && <img src={(isA ? h.outfit_b : h.outfit_a)!.image_url} className="w-full h-full object-cover" alt="" />}
                </div>
                <div className="flex-1 text-sm">
                  <div className="font-semibold">{isEnded ? (won ? <span className="text-neon">Won</span> : h.winner_id ? <span className="text-destructive">Lost</span> : <span className="text-muted-foreground">Tie</span>) : <span className="text-gold">{h.status}</span>}</div>
                  <div className="text-xs text-muted-foreground">{new Date(h.end_time).toLocaleDateString()}</div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}

function Stat({ label, v, accent }: { label: string; v: number | string; accent?: boolean }) {
  return (
    <div>
      <div className={`font-display text-2xl ${accent ? "text-gold" : "text-neon"}`}>{v}</div>
      <div className="text-xs text-muted-foreground uppercase">{label}</div>
    </div>
  );
}
