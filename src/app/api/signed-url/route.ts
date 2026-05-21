export async function POST() {
  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/get_signed_url?agent_id=${process.env.ELEVENLABS_AGENT_ID}`,
      {
        method: "GET",
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY!,
        },
      }
    );
    if (!response.ok) {
      throw new Error(`ElevenLabs API returned ${response.status}`);
    }
    const data = await response.json();
    return Response.json({ signed_url: data.signed_url });
  } catch {
    return Response.json(
      { success: false, error_code: "ELEVENLABS_ERROR", message: "Failed to get signed URL" },
      { status: 500 }
    );
  }
}
