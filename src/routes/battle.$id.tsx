import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Clock, Instagram, Share2, Copy, MessageCircle, Crown } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { finalizeBattle } from "@/lib/admin.functions";

export const Route = createFileRoute("/battle/$id")({
  component: BattlePage,
});

interface Battle {
  id: string;
  status: "scheduled" | "live" | "ended";
  start_time: string;
  end_time: string;
  total_votes_a: number;
  total_votes_b: number;
  contestant_a_id: string;
  contestant_b_id: string;
  winner_id: string | null;
  outfit_a: { image_url: string; caption: string | null } | null;
  outfit_b: { image_url: string; caption: string | null } | null;
  contestant_a: { username: string; instagram_handle: string | null; profile_photo: string | null } | null;
  contestant_b: { username: string; instagram_handle: string | null; profile_photo: string | null } | null;
}

function BattlePage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [b, setB] = useState<Battle | null>(null);
  const [myVote, setMyVote] = useState<"A" | "B" | null>(null);
  const [voting, setVoting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const finalize = useServerFn(finalizeBattle);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from("battles").select(`
        id,status,start_time,end_time,total_votes_a,total_votes_b,
        contestant_a_id,contestant_b_id,winner_id,
        outfit_a:outfits!battles_outfit_a_id_fkey(image_url,caption),
        outfit_b:outfits!battles_outfit_b_id_fkey(image_url,caption),
        contestant_a:profiles!battles_contestant_a_profile_fkey(username,instagram_handle,profile_photo),
        contestant_b:profiles!battles_contestant_b_profile_fkey(username,instagram_handle,profile_photo)
      `).eq("id", id).single();
      setB(data as unknown as Battle);
    };
    void load();
    const ch = supabase.channel(`battle-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "battles", filter: `id=eq.${id}` }, () => void load())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "votes", filter: `battle_id=eq.${id}` }, () => void load())
      .subscribe();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => { void supabase.removeChannel(ch); clearInterval(t); };
  }, [id]);

  useEffect(() => {
    if (!user || !b) { setMyVote(null); return; }
    supabase.from("votes").select("choice").eq("user_id", user.id).eq("battle_id", b.id).maybeSingle()
      .then(({ data }) => setMyVote((data?.choice as "A" | "B") ?? null));
  }, [user, b]);

  // auto-finalize if time elapsed and still live
  useEffect(() => {
    if (!b || b.status === "ended") return;
    if (new Date(b.end_time).getTime() <= now) {
      finalize({ data: { battleId: b.id } }).catch(() => {});
    }
  }, [b, now, finalize]);

  if (!b) {
    return <div className="mx-auto max-w-5xl px-4 py-16 text-center text-muted-foreground">Loading battle...</div>;
  }

  const total = b.total_votes_a + b.total_votes_b;
  const pa = total === 0 ? 50 : Math.round((b.total_votes_a / total) * 100);
  const pb = 100 - pa;
  const ended = b.status === "ended" || new Date(b.end_time).getTime() <= now;
  const diff = Math.max(0, new Date(b.end_time).getTime() - now);
  const h = Math.floor(diff / 3_600_000), m = Math.floor((diff % 3_600_000) / 60_000), s = Math.floor((diff % 60_000) / 1000);
  const winnerSide = b.winner_id === b.contestant_a_id ? "A" : b.winner_id === b.contestant_b_id ? "B" : null;

  const vote = async (choice: "A" | "B") => {
    if (!user) { toast.error("Sign in to vote"); nav({ to: "/auth" }); return; }
    if (myVote || ended) return;
    setVoting(true);
    const { error } = await supabase.from("votes").insert({ user_id: user.id, battle_id: b.id, choice });
    setVoting(false);
    if (error) { toast.error(error.message); return; }
    setMyVote(choice);
    toast.success(`Vote locked: ${choice === "A" ? b.contestant_a?.username : b.contestant_b?.username}`);
    await supabase.from("notifications").insert({
      user_id: user.id,
      message: `You voted for @${choice === "A" ? b.contestant_a?.username : b.contestant_b?.username}`,
      type: "vote",
      battle_id: b.id,
    });
  };

  const url = typeof window !== "undefined" ? window.location.href : "";
  const shareText = `Vote in this battle: @${b.contestant_a?.username} vs @${b.contestant_b?.username}`;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 pb-24">
      {/* timer */}
      <div className="flex items-center justify-center gap-2 mb-4">
        <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${ended ? "bg-muted text-muted-foreground" : "bg-neon text-background"}`}>
          <Clock className="size-3" />
          {ended ? "BATTLE ENDED" : `${h.toString().padStart(2,"0")}:${m.toString().padStart(2,"0")}:${s.toString().padStart(2,"0")}`}
        </span>
      </div>

      <div className="grid md:grid-cols-2 gap-3 md:gap-6 relative">
        <Side
          side="A" b={b} pct={pa} ended={ended} myVote={myVote} winner={winnerSide === "A"}
          onVote={() => vote("A")} voting={voting}
        />
        <Side
          side="B" b={b} pct={pb} ended={ended} myVote={myVote} winner={winnerSide === "B"}
          onVote={() => vote("B")} voting={voting}
        />
        <div className="hidden md:flex absolute inset-y-0 left-1/2 -translate-x-1/2 items-center pointer-events-none">
          <div className="font-display text-5xl bg-background border-4 border-neon text-neon rounded-full size-24 grid place-items-center shadow-neon">VS</div>
        </div>
      </div>

      <div className="mt-4 flex justify-center md:hidden">
        <div className="font-display text-3xl bg-background border-2 border-neon text-neon rounded-full size-16 grid place-items-center shadow-neon -my-12 relative z-10">VS</div>
      </div>

      {/* live bar */}
      <div className="mt-6 max-w-2xl mx-auto">
        <div className="flex justify-between text-sm font-bold mb-1">
          <span style={{ color: "var(--side-a)" }}>{pa}%</span>
          <span className="text-muted-foreground">{total} votes</span>
          <span style={{ color: "var(--side-b)" }}>{pb}%</span>
        </div>
        <div className="h-3 rounded-full bg-muted overflow-hidden flex">
          <div style={{ width: `${pa}%`, background: "var(--side-a)" }} className="transition-all" />
          <div style={{ width: `${pb}%`, background: "var(--side-b)" }} className="transition-all" />
        </div>
      </div>

      {ended && winnerSide && (
        <div className="mt-8 text-center rounded-2xl border border-gold/30 bg-gold/5 p-6">
          <Crown className="mx-auto size-8 text-gold" />
          <p className="font-display text-3xl mt-2">@{winnerSide === "A" ? b.contestant_a?.username : b.contestant_b?.username} TAKES THE W</p>
          <p className="text-sm text-muted-foreground">Final: {pa}% vs {pb}% · {total} votes</p>
        </div>
      )}

      {/* share */}
      <div className="mt-8 max-w-2xl mx-auto">
        <p className="text-center text-sm text-muted-foreground mb-3">Share this battle</p>
        <div className="grid grid-cols-3 gap-2">
          <Button variant="outline" className="gap-2"
            onClick={() => { void navigator.clipboard.writeText(url); toast.success("Link copied"); }}>
            <Copy className="size-4" /> Copy
          </Button>
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText + " " + url)}`} target="_blank" rel="noreferrer">
            <Button variant="outline" className="w-full gap-2"><MessageCircle className="size-4" />WhatsApp</Button>
          </a>
          <Button variant="outline" className="gap-2"
            onClick={async () => {
              const n = globalThis.navigator as (Navigator & { share?: (d: ShareData) => Promise<void> }) | undefined;
              if (n?.share) {
                try { await n.share({ title: "Drip Face Off", text: shareText, url }); } catch { /* ignore */ }
              } else if (n?.clipboard) {
                void n.clipboard.writeText(url); toast.success("Link copied — paste to your story");
              }
            }}>
            <Share2 className="size-4" />Story
          </Button>
        </div>
      </div>
    </main>
  );
}

function Side({ side, b, pct, ended, myVote, winner, onVote, voting }: {
  side: "A" | "B"; b: Battle; pct: number; ended: boolean; myVote: "A" | "B" | null;
  winner: boolean; onVote: () => void; voting: boolean;
}) {
  const o = side === "A" ? b.outfit_a : b.outfit_b;
  const c = side === "A" ? b.contestant_a : b.contestant_b;
  const color = side === "A" ? "var(--side-a)" : "var(--side-b)";
  const selected = myVote === side;
  return (
    <div className={`rounded-2xl overflow-hidden bg-card border-2 transition ${selected ? "shadow-neon" : "border-border"}`}
         style={selected ? { borderColor: color } : {}}>
      <div className="relative aspect-[4/5] bg-muted">
        {o?.image_url && <img src={o.image_url} alt={c?.username ?? side} className="w-full h-full object-cover" />}
        <div className="absolute top-3 left-3 font-display text-2xl rounded-md px-2 py-0.5 text-background" style={{ background: color }}>
          {side}
        </div>
        {winner && (
          <div className="absolute inset-0 grid place-items-center bg-background/40">
            <Crown className="size-16 text-gold drop-shadow-lg" />
          </div>
        )}
      </div>
      <div className="p-3">
        <Link to="/contestant/$username" params={{ username: c?.username ?? "" }} className="flex items-center gap-2 hover:text-neon">
          {c?.profile_photo
            ? <img src={c.profile_photo} className="size-8 rounded-full object-cover" alt="" />
            : <div className="size-8 rounded-full bg-muted" />}
          <div className="text-sm">
            <div className="font-bold">@{c?.username}</div>
            {c?.instagram_handle && (
              <div className="text-xs text-muted-foreground flex items-center gap-1"><Instagram className="size-3" />{c.instagram_handle}</div>
            )}
          </div>
        </Link>
        {o?.caption && <p className="text-xs text-muted-foreground mt-2 italic">"{o.caption}"</p>}
        <Button
          disabled={ended || !!myVote || voting}
          onClick={onVote}
          className="w-full mt-3 font-bold text-background"
          style={{ background: color, opacity: ended || myVote ? 0.6 : 1 }}
        >
          {selected ? "✓ Your Vote" : ended ? `${pct}%` : myVote ? `${pct}%` : `Vote ${side}`}
        </Button>
      </div>
    </div>
  );
}
