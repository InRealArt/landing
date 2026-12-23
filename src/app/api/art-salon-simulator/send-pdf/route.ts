import { NextResponse } from 'next/server'
import { z } from 'zod'
import { escapeHtml, sendEmailViaBrevo } from '@/utils/emailTemplates'
import { emailHighlight, emailLayout, emailNote, emailRows, emailText } from '@/utils/emailLayout'
import { generateArtSalonPDF } from '@/utils/pdfGenerator'

// Schema for validating the request data
const sendPDFSchema = z.object({
  formData: z.object({
    firstName: z.string(),
    lastName: z.string(),
    email: z.string().email(),
    phone: z.string()
  }),
  results: z.object({
    personalInfo: z.object({
      firstName: z.string(),
      lastName: z.string(),
      email: z.string(),
      phone: z.string()
    }),
    salonDetails: z.object({
      name: z.string(),
      formula: z.string(),
      days: z.number(),
      persons: z.number(),
      accommodationComfort: z.string(),
      professionalSupport: z.boolean()
    }),
    breakdown: z.object({
      transport: z.number(),
      accommodation: z.number(),
      pass: z.number(),
      comfortSupplement: z.number(),
      total: z.number()
    }),
    totalPersons: z.number()
  })
})

// Mail envoyé au visiteur ; withPdf = false quand la génération du PDF a échoué
function createArtSalonUserEmailTemplate(results: z.infer<typeof sendPDFSchema>['results'], withPdf = true): string {
  const { personalInfo, salonDetails, breakdown } = results
  const name = escapeHtml(`${personalInfo.firstName} ${personalInfo.lastName}`)
  const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

  return emailLayout({
    title: 'Votre simulation',
    accent: "Salon d'art",
    intro:
      emailText(`Bonjour ${name},`) +
      emailText(`Merci d'avoir utilisé notre simulateur de coûts pour les salons d'art. ${withPdf
        ? 'Vous trouverez en pièce jointe votre simulation détaillée au format PDF.'
        : 'Voici le détail de votre simulation :'}`),
    sections: [
      {
        title: 'Résumé de votre simulation',
        content: emailRows([
          ['Salon', escapeHtml(salonDetails.name)],
          ['Formule', capitalize(escapeHtml(salonDetails.formula))],
          ['Durée', `${salonDetails.days} jour(s)`],
          ['Personnes', `${results.totalPersons}${salonDetails.professionalSupport ? ' (+1 accompagnement professionnel)' : ''}`],
          ...(withPdf ? [] : [
            ['Confort hébergement', capitalize(escapeHtml(salonDetails.accommodationComfort))],
            ['Accompagnement pro', salonDetails.professionalSupport ? 'Oui' : 'Non'],
          ] as [string, string][]),
        ]),
      },
      ...(withPdf ? [] : [{
        title: 'Détail des coûts',
        content: emailRows([
          ['Transport', formatPrice(breakdown.transport)],
          ['Hébergement', formatPrice(breakdown.accommodation)],
          ['Pass salon', formatPrice(breakdown.pass)],
          ['Supplément confort', breakdown.comfortSupplement > 0 ? formatPrice(breakdown.comfortSupplement) : ''],
        ]),
      }]),
    ],
    closing:
      emailHighlight('Total estimé', formatPrice(breakdown.total)) +
      emailNote(withPdf
        ? '<strong>Votre simulation détaillée est disponible en pièce jointe.</strong> Elle contient tous les détails avec la répartition complète des coûts.'
        : '<strong>Simulation PDF en cours d\'envoi.</strong> Vous recevrez votre simulation détaillée au format PDF dans un email séparé sous peu.') +
      emailText("Cette simulation est calculée sur la base des informations que vous avez fournies. Pour une demande personnalisée ou des questions spécifiques, n'hésitez pas à nous contacter."),
    footer: "Votre partenaire pour l'art et les salons d'art.",
    contactEmail: 'teaminrealart@gmail.com',
  })
}

// Helper function to format prices
function formatPrice(amount: number): string {
  return amount.toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    
    // Validate the request data
    const result = sendPDFSchema.safeParse(body)
    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          message: 'Invalid request data',
          errors: result.error.format(),
        },
        { status: 400 }
      )
    }

    const { formData, results } = result.data

    try {
      // Try to generate PDF
      const pdfBuffer = await generateArtSalonPDF(formData, results)
      
      // Create PDF attachment
      const pdfAttachment = {
        name: `Simulation-Salon-Art-${formData.firstName}-${formData.lastName}-${new Date().toISOString().split('T')[0]}.pdf`,
        content: pdfBuffer.toString('base64')
      }

      // Send email to user with PDF attachment
      await sendEmailViaBrevo(
        formData.email,
        'Votre simulation salon d\'art - InRealArt',
        createArtSalonUserEmailTemplate(results),
        [pdfAttachment]
      )

      return NextResponse.json({
        success: true,
        message: 'PDF sent successfully'
      })

    } catch (pdfError) {
      console.error('PDF generation failed, sending email without PDF:', pdfError)
      
      // Fallback: send email without PDF but mention it will be sent separately
      const fallbackTemplate = createArtSalonUserEmailTemplate(results, false)

      // Send email without PDF
      await sendEmailViaBrevo(
        formData.email,
        'Votre simulation salon d\'art - InRealArt',
        fallbackTemplate
      )

      return NextResponse.json({
        success: true,
        message: 'Simulation sent successfully. PDF will be sent separately.'
      })
    }

  } catch (error) {
    console.error('Error sending emails:', error)
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to process request'
      },
      { status: 500 }
    )
  }
} 