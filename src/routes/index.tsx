import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BattleCard, type BattleSummary } from "@/components/BattleCard";
import { Flame, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Drip Face Off — Vote in Live Fashion Battles" },
      { name: "description", content: "Live 1v1 fashion battles. Pick your winner. Share to Stories. Where style competes." },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const [battles, setBattles] = useState<BattleSummary[] | null>(null);

  useEffect(() => {
    const load = async () => {
      // mark scheduled→live where start_time has passed
      await supabase.from("battles")
        .update({ status: "live" })
        .eq("status", "scheduled")
        .lte("start_time", new Date().toISOString());

      const { data } = await supabase
        .from("battles")
        .select(`id, end_time, total_votes_a, total_votes_b,
                 outfit_a:outfits!battles_outfit_a_id_fkey(image_url),
                 outfit_b:outfits!battles_outfit_b_id_fkey(image_url),
                 contestant_a:profiles!battles_contestant_a_profile_fkey(username, instagram_handle),
                 contestant_b:profiles!battles_contestant_b_profile_fkey(username, instagram_handle)`)
        .eq("status", "live")
        .gte("end_time", new Date().toISOString())
        .order("end_time", { ascending: true });
      setBattles((data ?? []) as unknown as BattleSummary[]);
    };
    void load();
    const ch = supabase.channel("home-battles")
      .on("postgres_changes", { event: "*", schema: "public", table: "battles" }, () => void load())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "votes" }, () => void load())
      .subscribe();
    const t = setInterval(load, 30_000);
    return () => { void supabase.removeChannel(ch); clearInterval(t); };
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <section className="relative overflow-hidden rounded-3xl bg-card border border-border p-8 md:p-12 mb-10 stripe-bg">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-background/60 px-3 py-1 text-xs font-semibold text-neon border border-neon/30">
            <Sparkles className="size-3" /> LIVE TODAY
          </div>
          <h1 className="font-display mt-4 text-5xl md:text-7xl leading-none">
            WHERE <span className="text-neon">STYLE</span><br />COMPETES
          </h1>
          <p className="mt-4 text-muted-foreground max-w-md">
            Daily 1v1 fashion battles. Cast your vote, crown the drip, share the showdown to Stories.
          </p>
          <div className="mt-6 flex gap-3 flex-wrap">
            <Link to="/auth"><Button className="bg-neon text-background hover:opacity-90 font-semibold gap-2"><Flame className="size-4" />Enter the Arena</Button></Link>
            <Link to="/leaderboard"><Button variant="outline">Leaderboard</Button></Link>
          </div>
        </div>
      </section>

      <div className="flex items-baseline justify-between mb-4">
        <h2 className="font-display text-3xl">Live Battles</h2>
        <span className="text-xs text-muted-foreground">Updates in real time</span>
      </div>

      {battles === null ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-2xl bg-card animate-pulse" />
          ))}
        </div>
      ) : battles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="font-display text-2xl mb-2">No live battles right now</p>
          <p className="text-muted-foreground text-sm">Check back soon — admins are curating the next showdown.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {battles.map((b) => <BattleCard key={b.id} b={b} />)}
        </div>
      )}
    </main>
  );
}
