import type { APIRoute } from "astro";
import { recordArenaVote } from "../../../db/queries";

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const { workId, winnerEditionId, loserEditionId } = body || {};
    if (!workId || !winnerEditionId || !loserEditionId || winnerEditionId === loserEditionId) {
      return new Response(JSON.stringify({ error: "Invalid vote payload" }), { status: 400 });
    }
    const result = await recordArenaVote(String(workId), String(winnerEditionId), String(loserEditionId));
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "Failed to record vote" }), { status: 500 });
  }
};
