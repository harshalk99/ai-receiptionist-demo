import { NextRequest } from "next/server";

const AGENT_ID = process.env.ELEVENLABS_AGENT_ID || "agent_5101kn7yekvgfgbsbvesdxy8axys";

export async function GET(req: NextRequest) {
  let conversationId = req.nextUrl.searchParams.get("conversation_id");

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "ELEVENLABS_API_KEY not configured" }, { status: 500 });
  }

  // If no conversation_id, fetch the latest conversation for this agent
  if (!conversationId || conversationId === "null" || conversationId === "undefined") {
    try {
      const listRes = await fetch(
        `https://api.elevenlabs.io/v1/convai/conversations?agent_id=${AGENT_ID}&page_size=1`,
        { headers: { "xi-api-key": apiKey } }
      );
      if (listRes.ok) {
        const listData = await listRes.json();
        const latest = listData?.conversations?.[0];
        if (latest?.conversation_id) {
          conversationId = latest.conversation_id;
          console.log("[call-summary] Using latest conversation:", conversationId);
        }
      }
    } catch (err) {
      console.error("[call-summary] Failed to fetch latest conversation:", err);
    }

    if (!conversationId) {
      return Response.json({ error: "No conversation found" }, { status: 404 });
    }
  }

  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversations/${conversationId}`,
      {
        headers: { "xi-api-key": apiKey },
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error("[call-summary] ElevenLabs API error:", res.status, text);
      return Response.json(
        { error: `ElevenLabs API returned ${res.status}` },
        { status: res.status }
      );
    }

    const data = await res.json();

    // Extract tool names from transcript tool_calls (root tool_names is often empty)
    const toolNamesFromTranscript = new Set<string>();
    if (Array.isArray(data.transcript)) {
      for (const entry of data.transcript) {
        if (Array.isArray(entry.tool_calls)) {
          for (const tc of entry.tool_calls) {
            if (tc.tool_name) toolNamesFromTranscript.add(tc.tool_name);
          }
        }
      }
    }

    // Count messages (user + agent text messages, excluding tool entries)
    const messageCount = Array.isArray(data.transcript)
      ? data.transcript.filter(
          (e: { role: string; message?: string }) =>
            (e.role === "user" || e.role === "agent") && e.message
        ).length
      : 0;

    // Extract data collection as simple key-value pairs
    const dataCollectionRaw =
      data.analysis?.data_collection_results || data.data_collection || {};
    const dataCollection: Record<string, string> = {};
    for (const [key, val] of Object.entries(dataCollectionRaw)) {
      const v = val as { value?: string };
      if (v?.value) dataCollection[key] = v.value;
    }

    // Extract evaluation criteria results
    const evaluations: { id: string; result: string; rationale: string }[] = [];
    const evalResults =
      data.analysis?.evaluation_criteria_results_list ||
      (data.analysis?.evaluation_criteria_results
        ? Object.values(data.analysis.evaluation_criteria_results)
        : []);
    for (const ev of evalResults as { criteria_id?: string; result?: string; rationale?: string }[]) {
      if (ev?.criteria_id) {
        evaluations.push({
          id: ev.criteria_id,
          result: ev.result || "unknown",
          rationale: ev.rationale || "",
        });
      }
    }

    return Response.json({
      conversation_id: data.conversation_id,
      agent_id: data.agent_id,
      status: data.status,
      call_duration_secs: data.metadata?.call_duration_secs ?? null,
      message_count: messageCount,
      termination_reason: data.metadata?.termination_reason ?? null,
      // Analysis
      transcript_summary:
        data.analysis?.transcript_summary || data.transcript_summary || null,
      call_summary_title:
        data.analysis?.call_summary_title || data.call_summary_title || null,
      call_successful:
        data.analysis?.call_successful ?? data.call_successful_analysis ?? null,
      // Structured data
      data_collection: dataCollection,
      evaluations,
      // Tools
      tool_names: [...toolNamesFromTranscript],
      // Transcript
      transcript: (data.transcript || []).map(
        (e: { role: string; message?: string; time_in_call_secs?: number }) => ({
          role: e.role,
          message: e.message || "",
          time_in_call_secs: e.time_in_call_secs,
        })
      ),
    });
  } catch (err) {
    console.error("[call-summary] Failed to fetch:", err);
    return Response.json(
      { error: "Failed to fetch conversation details" },
      { status: 500 }
    );
  }
}
