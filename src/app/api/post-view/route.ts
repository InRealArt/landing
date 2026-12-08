import { NextRequest } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'

// Compteur de vues des articles (consulté dans le back-office).
// Appelé par navigator.sendBeacon depuis PostDetail, une fois par affichage d'article.
// Pas de reCAPTCHA : compteur sans enjeu. Hors du proxy (le matcher exclut /api/).
const bodySchema = z.object({
  postId: z.number().int().positive(),
})

export async function POST(req: NextRequest) {
  // sendBeacon envoie une chaîne en text/plain : req.json() la parse quel que soit le Content-Type
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return new Response(null, { status: 400 })

  try {
    // updateMany : un id inconnu ou un article non publié ne compte pas et ne lève pas d'erreur (204)
    await prisma.seoPost.updateMany({
      where: { id: parsed.data.postId, status: 'PUBLISHED' },
      data: { viewsCount: { increment: 1 } },
    })
  } catch (error) {
    console.error("Erreur lors de l'incrémentation des vues:", error)
    return new Response(null, { status: 500 })
  }

  return new Response(null, { status: 204 })
}
