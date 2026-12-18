import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const slotSchema = z.object({
  index: z.number().int().positive(),
  serial: z.string().trim().min(1).max(80),
  id: z.string().uuid().optional(),
});

const bodySchema = z.object({
  centreId: z.string().uuid(),
  size: z.enum(["100", "50", "25"]),
  slots: z.array(slotSchema).min(1).max(50),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("ec_profiles")
    .select("role, centre_id, cluster_id")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    !["polling_agent", "cluster_agent", "admin", "coordinator"].includes(
      profile.role,
    )
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 },
    );
  }

  const { centreId, size, slots } = parsed.data;
  const admin = createAdminClient();

  const { data: centre } = await admin
    .from("ec_centres")
    .select("id, cluster_id, booklets_100, booklets_50, booklets_25")
    .eq("id", centreId)
    .maybeSingle();

  if (!centre) {
    return NextResponse.json({ error: "Centre not found" }, { status: 404 });
  }

  const allowed =
    profile.role === "admin" ||
    profile.role === "coordinator" ||
    (profile.role === "polling_agent" && profile.centre_id === centreId) ||
    (profile.role === "cluster_agent" &&
      profile.cluster_id === centre.cluster_id);

  if (!allowed) {
    return NextResponse.json(
      { error: "You are not assigned to this centre" },
      { status: 403 },
    );
  }

  const { data: election } = await admin
    .from("ec_elections")
    .select("is_locked")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (election?.is_locked) {
    return NextResponse.json(
      { error: "Election is locked — booklet serials cannot be changed" },
      { status: 403 },
    );
  }

  const issued =
    size === "100"
      ? centre.booklets_100
      : size === "50"
        ? centre.booklets_50
        : centre.booklets_25;

  if (issued <= 0) {
    return NextResponse.json(
      { error: `No ${size}-ballot booklets were issued to this centre` },
      { status: 400 },
    );
  }

  const normalized = slots.map((slot) => ({
    ...slot,
    serial: slot.serial.trim().toUpperCase(),
  }));
  const serials = normalized.map((s) => s.serial);
  if (new Set(serials).size !== serials.length) {
    return NextResponse.json(
      { error: "Serial numbers in this group must be unique" },
      { status: 400 },
    );
  }

  const { data: existingRows } = await admin
    .from("ec_booklets")
    .select("id, serial_number, size")
    .eq("centre_id", centreId);

  const otherSerials = new Set(
    (existingRows ?? [])
      .filter(
        (row) =>
          !normalized.some((slot) => slot.id && slot.id === row.id) &&
          row.size !== size,
      )
      .map((row) => String(row.serial_number).toUpperCase()),
  );

  // Also treat same-size rows not being updated in this request as taken.
  for (const row of existingRows ?? []) {
    if (row.size !== size) continue;
    const claimed = normalized.some((slot) => slot.id === row.id);
    if (!claimed) {
      otherSerials.add(String(row.serial_number).toUpperCase());
    }
  }

  for (const serial of serials) {
    if (otherSerials.has(serial)) {
      return NextResponse.json(
        { error: `Serial ${serial} is already used on another booklet` },
        { status: 409 },
      );
    }
  }

  const saved: { index: number; id: string; serial: string }[] = [];

  for (const slot of normalized) {
    if (slot.index > issued) {
      return NextResponse.json(
        { error: `Booklet #${slot.index} is beyond the ${issued} issued` },
        { status: 400 },
      );
    }

    if (slot.id) {
      const { data, error } = await admin
        .from("ec_booklets")
        .update({
          serial_number: slot.serial,
          confirmed_at: new Date().toISOString(),
          confirmed_by: user.id,
        })
        .eq("id", slot.id)
        .eq("centre_id", centreId)
        .select("id, serial_number")
        .maybeSingle();
      if (error || !data) {
        return NextResponse.json(
          { error: error?.message ?? "Could not update booklet serial" },
          { status: 400 },
        );
      }
      saved.push({
        index: slot.index,
        id: data.id,
        serial: data.serial_number,
      });
    } else {
      const { data, error } = await admin
        .from("ec_booklets")
        .insert({
          centre_id: centreId,
          size,
          serial_number: slot.serial,
          confirmed_at: new Date().toISOString(),
          confirmed_by: user.id,
        })
        .select("id, serial_number")
        .maybeSingle();
      if (error || !data) {
        return NextResponse.json(
          { error: error?.message ?? "Could not save booklet serial" },
          { status: 400 },
        );
      }
      saved.push({
        index: slot.index,
        id: data.id,
        serial: data.serial_number,
      });
    }
  }

  await admin.from("ec_audit_logs").insert({
    actor_id: user.id,
    action: "booklets_size_saved",
    entity_type: "centre",
    entity_id: centreId,
    new_value: { size, serials },
  });

  return NextResponse.json({ ok: true, size, saved });
}
