import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const ADMIN_PASSWORD = "DRIPOFF2026";

export const claimAdminRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ password: z.string().min(1).max(100) }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.password !== ADMIN_PASSWORD) {
      throw new Error("Invalid admin password");
    }
    const userId = context.userId;
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: userId, role: "admin" });
    if (error && !error.message.toLowerCase().includes("duplicate")) {
      throw new Error(error.message);
    }
    return { ok: true };
  });

export const becomeContestant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: context.userId, role: "contestant" });
    if (error && !error.message.toLowerCase().includes("duplicate")) {
      throw new Error(error.message);
    }
    return { ok: true };
  });

export const finalizeBattle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ battleId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { data: battle, error } = await supabaseAdmin
      .from("battles").select("*").eq("id", data.battleId).single();
    if (error || !battle) throw new Error("Battle not found");
    if (battle.status === "ended") return { ok: true, winnerId: battle.winner_id };

    const winnerId =
      battle.total_votes_a === battle.total_votes_b
        ? null
        : battle.total_votes_a > battle.total_votes_b
        ? battle.contestant_a_id
        : battle.contestant_b_id;
    const loserId =
      winnerId === null ? null
      : winnerId === battle.contestant_a_id ? battle.contestant_b_id : battle.contestant_a_id;

    await supabaseAdmin.from("battles").update({
      status: "ended", winner_id: winnerId,
    }).eq("id", battle.id);

    if (winnerId) {
      const { data: w } = await supabaseAdmin.from("profiles").select("wins").eq("id", winnerId).single();
      const { data: l } = loserId
        ? await supabaseAdmin.from("profiles").select("losses").eq("id", loserId).single()
        : { data: null };
      if (w) await supabaseAdmin.from("profiles").update({ wins: (w.wins ?? 0) + 1 }).eq("id", winnerId);
      if (l && loserId) await supabaseAdmin.from("profiles").update({ losses: (l.losses ?? 0) + 1 }).eq("id", loserId);
    }

    return { ok: true, winnerId };
  });
