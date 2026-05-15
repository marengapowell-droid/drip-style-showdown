import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Trophy, Crown } from "lucide-react";

export const Route = createFileRoute("/leaderboard")({
  head: () => ({ meta: [{ title: "Leaderboard — Drip Face Off" }, { name: "description", content: "Top fashion battlers, ranked by wins." }] }),
  component: LeaderboardPage,
});

interface Row { id: string; username: string; profile_photo: string | null; instagram_handle: string | null; wins: number; losses: number; }

function LeaderboardPage() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    supabase.from("profiles")
      .select("id,username,profile_photo,instagram_handle,wins,losses")
      .order("wins", { ascending: false }).order("losses", { ascending: true }).limit(50)
      .then(({ data }) => setRows((data ?? []) as Row[]));
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <Trophy className="size-7 text-gold" />
        <h1 className="font-display text-4xl">Leaderboard</h1>
      </div>
      <div className="rounded-2xl bg-card border border-border overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">No battlers ranked yet.</p>
        ) : rows.map((r, i) => {
          const total = r.wins + r.losses;
          const rate = total === 0 ? 0 : Math.round((r.wins / total) * 100);
          return (
            <div key={r.id} className="flex items-center gap-3 p-3 border-b border-border/50 last:border-0 hover:bg-muted/30">
              <div className="font-display text-2xl w-10 text-center" style={{ color: i === 0 ? "var(--gold)" : i < 3 ? "var(--neon)" : undefined }}>
                {i + 1}
              </div>
              {r.profile_photo
                ? <img src={r.profile_photo} className="size-10 rounded-full object-cover" alt="" />
                : <div className="size-10 rounded-full bg-muted grid place-items-center text-xs">{r.username[0]?.toUpperCase()}</div>}
              <div className="flex-1 min-w-0">
                <div className="font-semibold flex items-center gap-1">@{r.username}{i === 0 && <Crown className="size-4 text-gold" />}</div>
                {r.instagram_handle && <div className="text-xs text-muted-foreground truncate">{r.instagram_handle}</div>}
              </div>
              <div className="text-right text-sm">
                <div className="font-bold text-neon">{r.wins}W</div>
                <div className="text-xs text-muted-foreground">{r.losses}L · {rate}%</div>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
