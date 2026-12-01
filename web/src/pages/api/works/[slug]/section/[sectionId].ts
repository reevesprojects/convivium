import type { APIRoute } from "astro";
import { getSectionAlignedData } from "../../../../../db/queries";

export const GET: APIRoute = async ({ params }) => {
  const { slug, sectionId } = params;
  if (!slug) return new Response(JSON.stringify({ error: "Missing work slug" }), { status: 400 });
  const data = await getSectionAlignedData(slug, sectionId);
  if (!data) return new Response(JSON.stringify({ error: "Section not found" }), { status: 404 });
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
};
