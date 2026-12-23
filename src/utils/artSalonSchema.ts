import { z } from 'zod'

const name = z.string().trim().min(1).max(80)
const phone = z.string().trim().max(30)
const amount = z.number().min(0).max(10_000_000)

const contact = z.object({
  firstName: name,
  lastName: name,
  email: z.string().trim().email().max(254),
  phone,
})

/**
 * Schéma partagé des routes /api/art-salon-simulator/* : les deux envoient un e-mail,
 * jeton reCAPTCHA v3 obligatoire et longueurs bornées (contenu repris dans les e-mails).
 */
export const artSalonRequestSchema = z.object({
  formData: contact,
  results: z.object({
    personalInfo: contact,
    salonDetails: z.object({
      name: z.string().max(120),
      formula: z.string().max(20),
      days: z.number().min(0).max(365),
      persons: z.number().min(0).max(100),
      accommodationComfort: z.string().max(30),
      professionalSupport: z.boolean(),
    }),
    breakdown: z.object({
      transport: amount,
      accommodation: amount,
      pass: amount,
      comfortSupplement: amount,
      total: amount,
    }),
    totalPersons: z.number().min(0).max(101),
  }),
  recaptchaToken: z.string().min(1),
})
