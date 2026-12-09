import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const respond = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!
    );

    const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "");

    if (!jwt) {
      return respond({ error: "Sign in first" }, 401);
    }

    const { data: { user }, error } = await supabase.auth.getUser(jwt);

    if (error || !user) {
      return respond({ error: "Unauthorized" }, 401);
    }

    const { search } = await req.json();

    if (typeof search !== "string" || !search.trim() || search.length > 100) {
      return respond({ error: "Enter a valid comic title" }, 400);
    }

    const token = Deno.env.get("METRON_TOKEN");

    if (!token) {
      return respond({ error: "API token not configured" }, 500);
    }

    const url = new URL("https://metron.cloud/api/issue/");
    url.searchParams.set("series_name", search.trim());

    const response = await fetch(url, {
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/json",
      },
    });

    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
      return respond({ error: "Metron API request failed" }, 502);
    }

    const data = await response.json();
    return respond(data);

  } catch {
    return respond({ error: "Unable to search comics" }, 500);
  }
});