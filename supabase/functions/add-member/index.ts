import { createClient, type User } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ADD_MEMBER_APP_ORIGIN") ?? "https://preview--fieldbuddy-plus.lovable.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const allowedRoles = new Set(["hr_admin", "manager", "supervisor", "field_employee"]);
const perPage = 1000;

async function findUserByEmail(adminClient: any, email: string): Promise<User | null> {
  for (let page = 1; ; page += 1) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (error) throw error;

    const match = data.users.find((user: User) => user.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < perPage) return null;
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Server authentication is not configured" }, 500);
  }

  const token = authorization.slice("Bearer ".length);
  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid or expired session" }, 401);
  const actorId = authData.user.id;

  let input: { organizationId?: string; email?: string; role?: string; displayName?: string };
  try {
    input = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const organizationId = input.organizationId;
  const email = input.email?.trim().toLowerCase();
  const role = input.role ?? "field_employee";
  const displayName = input.displayName?.trim() ?? "";

  if (!organizationId || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "Enter a valid registered work email and organization." }, 400);
  }
  if (!allowedRoles.has(role)) return json({ error: "This role cannot be assigned through this form." }, 400);
  if (displayName.length > 120) return json({ error: "Employee name is too long." }, 400);

  const { data: actorMembership, error: membershipError } = await adminClient
    .from("organization_members")
    .select("role,status")
    .eq("organization_id", organizationId)
    .eq("user_id", actorId)
    .maybeSingle();

  if (membershipError) return json({ error: "Unable to verify organization permissions." }, 500);
  if (!actorMembership || actorMembership.status !== "active" ||
      !["org_admin", "hr_admin"].includes(actorMembership.role)) {
    return json({ error: "You are not authorized to add employees to this organization." }, 403);
  }

  let employee: User | null;
  try {
    employee = await findUserByEmail(adminClient, email);
  } catch (error) {
    console.error("Unable to search registered employee accounts", error);
    return json({ error: "Unable to look up the registered employee account. Please retry later." }, 500);
  }

  if (!employee) {
    return json({
      error: "No FieldBuddy account was found for this email. Ask the employee to create an account first. This action does not send an email.",
    }, 404);
  }

  const { data: existingMembership, error: existingError } = await adminClient
    .from("organization_members")
    .select("id,status")
    .eq("organization_id", organizationId)
    .eq("user_id", employee.id)
    .maybeSingle();

  if (existingError) return json({ error: "Unable to check existing organization access." }, 500);
  if (existingMembership) {
    return json({
      error: existingMembership.status === "active"
        ? "This employee is already a member of the organization."
        : "This employee already has a membership record. Ask an administrator to review its current status.",
    }, 409);
  }

  const isEmailConfirmed = Boolean(employee.email_confirmed_at ?? employee.confirmed_at);
  const { data: membership, error: insertError } = await adminClient
    .from("organization_members")
    .insert({
      organization_id: organizationId,
      user_id: employee.id,
      role,
      status: isEmailConfirmed ? "active" : "invited",
      invited_by: actorId,
      joined_at: isEmailConfirmed ? new Date().toISOString() : null,
    })
    .select("id,organization_id,user_id,role,status")
    .single();

  if (insertError) {
    console.error("Unable to create employee organization membership", insertError);
    return json({ error: "The employee account was found, but organization access could not be added." }, 500);
  }

  if (displayName) {
    const { error: profileError } = await adminClient
      .from("profiles")
      .update({ display_name: displayName })
      .eq("id", employee.id);
    if (profileError) console.error("Employee was added, but the optional display name could not be updated", profileError);
  }

  const { error: auditError } = await adminClient.from("audit_logs").insert({
    organization_id: organizationId,
    actor_id: actorId,
    action: "member.added",
    entity_type: "organization_member",
    entity_id: membership.id,
    metadata: { email, role },
  });
  if (auditError) console.error("Unable to record employee-add audit event", auditError);

  return json({
    membership,
    message: isEmailConfirmed
      ? "Employee added. No email was sent."
      : "Employee added with pending status. Their membership will activate after they verify their registration email. No email was sent.",
  }, 201);
});
