import { Link } from "@tanstack/react-router";
import { Clock, Instagram } from "lucide-react";
import { useEffect, useState } from "react";

export interface BattleSummary {
  id: string;
  end_time: string;
  total_votes_a: number;
  total_votes_b: number;
  outfit_a: { image_url: string } | null;
  outfit_b: { image_url: string } | null;
  contestant_a: { username: string; instagram_handle: string | null } | null;
  contestant_b: { username: string; instagram_handle: string | null } | null;
}

function useCountdown(target: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const diff = Math.max(0, new Date(target).getTime() - now);
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  return diff === 0 ? "Ended" : `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function BattleCard({ b }: { b: BattleSummary }) {
  const total = b.total_votes_a + b.total_votes_b;
  const pa = total === 0 ? 50 : Math.round((b.total_votes_a / total) * 100);
  const pb = 100 - pa;
  const cd = useCountdown(b.end_time);

  return (
    <Link to="/battle/$id" params={{ id: b.id }}
      className="group block rounded-2xl overflow-hidden bg-card shadow-card border border-border hover:border-neon transition">
      <div className="grid grid-cols-2 relative">
        <div className="aspect-square bg-muted overflow-hidden">
          {b.outfit_a?.image_url && (
            <img src={b.outfit_a.image_url} alt={b.contestant_a?.username ?? "A"}
              className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
          )}
        </div>
        <div className="aspect-square bg-muted overflow-hidden">
          {b.outfit_b?.image_url && (
            <img src={b.outfit_b.image_url} alt={b.contestant_b?.username ?? "B"}
              className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
          )}
        </div>
        <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 flex items-center pointer-events-none">
          <div className="font-display text-3xl bg-background border-2 border-neon text-neon rounded-full size-14 grid place-items-center shadow-neon">
            VS
          </div>
        </div>
        <div className="absolute top-2 right-2 glass px-2 py-1 rounded-md text-xs flex items-center gap-1">
          <Clock className="size-3" /> {cd}
        </div>
      </div>

      <div className="p-3 space-y-2">
        <div className="flex justify-between text-xs">
          <div>
            <div className="font-semibold">@{b.contestant_a?.username}</div>
            {b.contestant_a?.instagram_handle && (
              <div className="text-muted-foreground flex items-center gap-1"><Instagram className="size-3" />{b.contestant_a.instagram_handle}</div>
            )}
          </div>
          <div className="text-right">
            <div className="font-semibold">@{b.contestant_b?.username}</div>
            {b.contestant_b?.instagram_handle && (
              <div className="text-muted-foreground flex items-center gap-1 justify-end"><Instagram className="size-3" />{b.contestant_b.instagram_handle}</div>
            )}
          </div>
        </div>

        <div className="h-2 rounded-full bg-muted overflow-hidden flex">
          <div style={{ width: `${pa}%` }} className="bg-[var(--side-a)] transition-all" />
          <div style={{ width: `${pb}%` }} className="bg-[var(--side-b)] transition-all" />
        </div>
        <div className="flex justify-between text-xs font-semibold">
          <span style={{ color: "var(--side-a)" }}>{pa}%</span>
          <span className="text-muted-foreground">{total} votes</span>
          <span style={{ color: "var(--side-b)" }}>{pb}%</span>
        </div>
      </div>
    </Link>
  );
}
