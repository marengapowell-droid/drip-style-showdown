import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Shield, Search, Calendar } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { claimAdminRole } from "@/lib/admin.functions";

export const Route = createFileRoute("/admin")({ component: AdminPage });

interface Person { id: string; username: string; instagram_handle: string | null; profile_photo: string | null; style_category: string | null; }
interface Outfit { id: string; image_url: string; caption: string | null; }

function AdminPage() {
  const { user, isAdmin, loading, refreshRoles } = useAuth();
  const nav = useNavigate();
  const claim = useServerFn(claimAdminRole);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", search: { tab: "login", redirect: "/admin" } });
  }, [loading, user, nav]);

  if (!user) return null;

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl bg-card border border-gold/30 p-6 text-center">
          <Shield className="mx-auto size-10 text-gold" />
          <h1 className="font-display text-3xl mt-2">Admin Access</h1>
          <p className="text-sm text-muted-foreground mt-1">Enter the admin password to unlock the dashboard.</p>
          <form className="mt-6 space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try { await claim({ data: { password: pw } }); await refreshRoles(); toast.success("Admin unlocked"); }
            catch (err) { toast.error((err as Error).message); }
            finally { setBusy(false); }
          }}>
            <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Admin password" required />
            <Button type="submit" className="w-full bg-gold text-background font-semibold" disabled={busy}>
              {busy ? "Verifying..." : "Unlock Admin"}
            </Button>
          </form>
        </div>
      </main>
    );
  }

  return <AdminDashboard />;
}

function AdminDashboard() {
  const [searchA, setSearchA] = useState("");
  const [searchB, setSearchB] = useState("");
  const [resultsA, setResultsA] = useState<Person[]>([]);
  const [resultsB, setResultsB] = useState<Person[]>([]);
  const [pickA, setPickA] = useState<Person | null>(null);
  const [pickB, setPickB] = useState<Person | null>(null);
  const [outfitsA, setOutfitsA] = useState<Outfit[]>([]);
  const [outfitsB, setOutfitsB] = useState<Outfit[]>([]);
  const [outfitA, setOutfitA] = useState<string>("");
  const [outfitB, setOutfitB] = useState<string>("");
  const [start, setStart] = useState(() => new Date().toISOString().slice(0, 16));
  const [end, setEnd] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<Array<{ id: string; status: string; end_time: string; total_votes_a: number; total_votes_b: number; ca: string; cb: string }>>([]);

  const search = async (q: string, set: (r: Person[]) => void) => {
    if (!q.trim()) { set([]); return; }
    const { data } = await supabase.from("profiles")
      .select("id,username,instagram_handle,profile_photo,style_category")
      .or(`username.ilike.%${q}%,instagram_handle.ilike.%${q}%,style_category.ilike.%${q}%`)
      .limit(8);
    set((data ?? []) as Person[]);
  };
  useEffect(() => { const t = setTimeout(() => search(searchA, setResultsA), 200); return () => clearTimeout(t); }, [searchA]);
  useEffect(() => { const t = setTimeout(() => search(searchB, setResultsB), 200); return () => clearTimeout(t); }, [searchB]);

  useEffect(() => {
    if (!pickA) { setOutfitsA([]); setOutfitA(""); return; }
    supabase.from("outfits").select("id,image_url,caption").eq("user_id", pickA.id).order("created_at",{ascending:false}).then(({data}) => setOutfitsA((data??[]) as Outfit[]));
  }, [pickA]);
  useEffect(() => {
    if (!pickB) { setOutfitsB([]); setOutfitB(""); return; }
    supabase.from("outfits").select("id,image_url,caption").eq("user_id", pickB.id).order("created_at",{ascending:false}).then(({data}) => setOutfitsB((data??[]) as Outfit[]));
  }, [pickB]);

  const loadRecent = async () => {
    const { data } = await supabase.from("battles")
      .select("id,status,end_time,total_votes_a,total_votes_b, contestant_a:profiles!battles_contestant_a_profile_fkey(username), contestant_b:profiles!battles_contestant_b_profile_fkey(username)")
      .order("created_at",{ascending:false}).limit(10);
    type Row = { id: string; status: string; end_time: string; total_votes_a: number; total_votes_b: number; contestant_a: { username: string } | null; contestant_b: { username: string } | null };
    setRecent(((data ?? []) as unknown as Row[]).map((r) =>
      ({ id: r.id, status: r.status, end_time: r.end_time, total_votes_a: r.total_votes_a, total_votes_b: r.total_votes_b, ca: r.contestant_a?.username ?? "", cb: r.contestant_b?.username ?? "" })));
  };
  useEffect(() => { void loadRecent(); }, []);

  const publish = async () => {
    if (!pickA || !pickB || !outfitA || !outfitB) { toast.error("Select both contestants and outfits"); return; }
    if (pickA.id === pickB.id) { toast.error("Pick two different contestants"); return; }
    const startTime = new Date(start);
    const endTime = new Date(end);
    if (endTime <= startTime) { toast.error("End must be after start"); return; }
    if (endTime.getTime() - startTime.getTime() > 24 * 3600 * 1000) { toast.error("Max 24h battle"); return; }
    setBusy(true);
    const status = startTime.getTime() <= Date.now() ? "live" : "scheduled";
    const { error } = await supabase.from("battles").insert({
      contestant_a_id: pickA.id, contestant_b_id: pickB.id,
      outfit_a_id: outfitA, outfit_b_id: outfitB,
      start_time: startTime.toISOString(), end_time: endTime.toISOString(), status,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Battle published");
    setPickA(null); setPickB(null); setSearchA(""); setSearchB(""); setOutfitA(""); setOutfitB("");
    void loadRecent();
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 space-y-8">
      <div className="flex items-center gap-2">
        <Shield className="size-6 text-gold" />
        <h1 className="font-display text-4xl">Admin Dashboard</h1>
      </div>

      <section className="rounded-2xl bg-card border border-border p-6">
        <h2 className="font-display text-2xl mb-4">Create Battle</h2>
        <div className="grid md:grid-cols-2 gap-6">
          <SidePicker label="Contestant A" color="var(--side-a)" search={searchA} setSearch={setSearchA}
            results={resultsA} pick={pickA} setPick={setPickA} outfits={outfitsA} outfit={outfitA} setOutfit={setOutfitA} />
          <SidePicker label="Contestant B" color="var(--side-b)" search={searchB} setSearch={setSearchB}
            results={resultsB} pick={pickB} setPick={setPickB} outfits={outfitsB} outfit={outfitB} setOutfit={setOutfitB} />
        </div>

        <div className="mt-6 grid sm:grid-cols-2 gap-4">
          <div><Label className="flex items-center gap-1"><Calendar className="size-3" />Start</Label>
            <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div><Label className="flex items-center gap-1"><Calendar className="size-3" />End (max +24h)</Label>
            <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
        </div>

        <Button onClick={publish} disabled={busy} className="mt-6 w-full bg-neon text-background font-bold text-lg h-12">
          {busy ? "Publishing..." : "Publish Battle"}
        </Button>
      </section>

      <section className="rounded-2xl bg-card border border-border p-6">
        <h2 className="font-display text-2xl mb-3">Recent Battles</h2>
        {recent.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
          <div className="divide-y divide-border">
            {recent.map((r) => (
              <div key={r.id} className="py-2 flex items-center justify-between text-sm">
                <span>@{r.ca} <span className="text-muted-foreground">vs</span> @{r.cb}</span>
                <span className="text-xs">{r.total_votes_a}–{r.total_votes_b}</span>
                <span className={`text-xs uppercase ${r.status === "live" ? "text-neon" : r.status === "ended" ? "text-muted-foreground" : "text-gold"}`}>{r.status}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function SidePicker({ label, color, search, setSearch, results, pick, setPick, outfits, outfit, setOutfit }: {
  label: string; color: string; search: string; setSearch: (s: string) => void;
  results: Person[]; pick: Person | null; setPick: (p: Person | null) => void;
  outfits: Outfit[]; outfit: string; setOutfit: (s: string) => void;
}) {
  return (
    <div className="rounded-xl border-2 p-4" style={{ borderColor: color }}>
      <div className="font-display text-lg mb-2" style={{ color }}>{label}</div>
      {!pick ? (
        <>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by username, IG, or category" className="pl-8" />
          </div>
          <div className="mt-2 max-h-60 overflow-y-auto space-y-1">
            {results.map((p) => (
              <button key={p.id} onClick={() => setPick(p)} className="w-full text-left flex items-center gap-2 p-2 rounded hover:bg-muted">
                {p.profile_photo
                  ? <img src={p.profile_photo} className="size-8 rounded-full object-cover" alt="" />
                  : <div className="size-8 rounded-full bg-muted" />}
                <div className="text-sm">
                  <div className="font-semibold">@{p.username}</div>
                  <div className="text-xs text-muted-foreground">{p.instagram_handle ?? ""} {p.style_category ? `· ${p.style_category}` : ""}</div>
                </div>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div>
          <div className="flex items-center gap-2 p-2 rounded bg-muted">
            {pick.profile_photo
              ? <img src={pick.profile_photo} className="size-10 rounded-full object-cover" alt="" />
              : <div className="size-10 rounded-full bg-card" />}
            <div className="flex-1 text-sm">
              <div className="font-semibold">@{pick.username}</div>
              <div className="text-xs text-muted-foreground">{pick.instagram_handle ?? ""}</div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setPick(null)}>Change</Button>
          </div>
          <p className="text-xs text-muted-foreground mt-3 mb-1">Pick an outfit ({outfits.length})</p>
          {outfits.length === 0 ? (
            <p className="text-xs text-destructive">This contestant hasn't uploaded any outfits.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {outfits.map((o) => (
                <button key={o.id} onClick={() => setOutfit(o.id)}
                  className={`aspect-square rounded overflow-hidden border-2 transition ${outfit === o.id ? "border-neon shadow-neon" : "border-transparent"}`}>
                  <img src={o.image_url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
