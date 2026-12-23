/** Zīmēts auto testa projektam (zars tests/*). */
import { foto } from "@/scripts/iriss-pasutijums/foto.mjs";
export async function GET(_r: Request, ctx: { params: Promise<{ f: string }> }) {
  if (process.env.TESTA_PROJEKTS !== "1") return new Response("", { status: 404 });
  const m = /^(\d+)-(\d)/.exec((await ctx.params).f);
  return new Response(foto(m ? Number(m[1]) + Number(m[2]) * 3 : 1), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
}
