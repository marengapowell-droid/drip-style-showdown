import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Flame } from "lucide-react";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({
    tab: (s.tab as string) ?? "login",
    redirect: (s.redirect as string) ?? "",
  }),
  component: AuthPage,
});

const CATS = ["Streetwear","Luxury","Casual","Vintage","Techwear","Afrofashion","Other"] as const;

function AuthPage() {
  const { tab, redirect } = useSearch({ from: "/auth" });
  const nav = useNavigate();
  const { user, loading } = useAuth();

  if (!loading && user) {
    nav({ to: redirect || "/" });
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <div className="text-center mb-6">
        <div className="inline-grid place-items-center size-12 bg-neon rounded-xl shadow-neon mb-3">
          <Flame className="size-6 text-background" />
        </div>
        <h1 className="font-display text-4xl">Enter the Arena</h1>
        <p className="text-sm text-muted-foreground mt-1">Vote, compete, get crowned.</p>
      </div>
      <Tabs defaultValue={tab}>
        <TabsList className="grid grid-cols-2 w-full">
          <TabsTrigger value="login">Sign In</TabsTrigger>
          <TabsTrigger value="signup">Sign Up</TabsTrigger>
        </TabsList>
        <TabsContent value="login"><LoginForm redirectTo={redirect} /></TabsContent>
        <TabsContent value="signup"><SignupForm redirectTo={redirect} /></TabsContent>
      </Tabs>
    </main>
  );
}

function LoginForm({ redirectTo }: { redirectTo?: string }) {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-4 mt-6" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) { toast.error(error.message); return; }
      toast.success("Welcome back");
      nav({ to: redirectTo || "/" });
    }}>
      <div><Label>Email</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div><Label>Password</Label><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      <Button type="submit" className="w-full bg-neon text-background font-semibold" disabled={busy}>
        {busy ? "Signing in..." : "Sign In"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Want admin access? Sign in first, then go to{" "}
        <Link to="/auth" search={{ tab: "login", redirect: "/admin" }} className="text-gold underline">admin</Link>.
      </p>
    </form>
  );
}

function SignupForm({ redirectTo }: { redirectTo?: string }) {
  void redirectTo;
  const nav = useNavigate();
  const [role, setRole] = useState<"voter" | "contestant">("voter");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [instagram, setInstagram] = useState("");
  const [category, setCategory] = useState<string>("");
  const [busy, setBusy] = useState(false);

  return (
    <form className="space-y-4 mt-6" onSubmit={async (e) => {
      e.preventDefault();
      if (role === "contestant" && !instagram.trim()) {
        toast.error("Instagram handle is required for contestants");
        return;
      }
      setBusy(true);
      const { error } = await supabase.auth.signUp({
        email, password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            username: username.trim(),
            instagram_handle: instagram.trim() || null,
            style_category: role === "contestant" ? category || null : null,
            role,
          },
        },
      });
      setBusy(false);
      if (error) { toast.error(error.message); return; }
      toast.success("Account created — welcome to the arena");
      nav({ to: role === "contestant" ? "/profile" : "/" });
    }}>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setRole("voter")}
          className={`rounded-lg border p-3 text-sm font-semibold transition ${role === "voter" ? "border-neon bg-neon/10 text-neon" : "border-border"}`}>
          Voter<br /><span className="text-xs font-normal text-muted-foreground">Vote on battles</span>
        </button>
        <button type="button" onClick={() => setRole("contestant")}
          className={`rounded-lg border p-3 text-sm font-semibold transition ${role === "contestant" ? "border-neon bg-neon/10 text-neon" : "border-border"}`}>
          Contestant<br /><span className="text-xs font-normal text-muted-foreground">Upload your fits</span>
        </button>
      </div>
      <div><Label>Username *</Label><Input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="yourhandle" /></div>
      <div><Label>Email *</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div><Label>Password *</Label><Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      {role === "contestant" && (
        <>
          <div><Label>Instagram Handle *</Label><Input required value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@yourhandle" /></div>
          <div>
            <Label>Style Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue placeholder="Pick your lane" /></SelectTrigger>
              <SelectContent>{CATS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </>
      )}
      <Button type="submit" className="w-full bg-neon text-background font-semibold" disabled={busy}>
        {busy ? "Creating..." : "Create Account"}
      </Button>
    </form>
  );
}
