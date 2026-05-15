import { Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Trophy, Shield, User as UserIcon, LogOut, Flame } from "lucide-react";
import { NotificationBell } from "./NotificationBell";

export function Header() {
  const { user, isAdmin, signOut } = useAuth();
  const nav = useNavigate();
  return (
    <header className="sticky top-0 z-40 glass border-b border-border">
      <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="size-8 grid place-items-center bg-neon rounded-md shadow-neon group-hover:scale-105 transition">
            <Flame className="size-4 text-background" />
          </div>
          <span className="font-display text-2xl tracking-wider">DRIP <span className="text-neon">FACE OFF</span></span>
        </Link>
        <nav className="flex items-center gap-1">
          <Link to="/leaderboard">
            <Button variant="ghost" size="sm" className="gap-1"><Trophy className="size-4" />Leaders</Button>
          </Link>
          {user && <NotificationBell />}
          {isAdmin && (
            <Link to="/admin">
              <Button variant="ghost" size="sm" className="gap-1 text-gold"><Shield className="size-4" />Admin</Button>
            </Link>
          )}
          {user ? (
            <>
              <Link to="/profile">
                <Button variant="ghost" size="sm" className="gap-1"><UserIcon className="size-4" />Profile</Button>
              </Link>
              <Button variant="ghost" size="icon" onClick={async () => { await signOut(); nav({ to: "/" }); }}>
                <LogOut className="size-4" />
              </Button>
            </>
          ) : (
            <Link to="/auth">
              <Button size="sm" className="bg-neon text-background hover:opacity-90 font-semibold">Join</Button>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
