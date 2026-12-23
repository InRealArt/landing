import { NextRequest, NextResponse } from 'next/server'
import { escapeHtml, sendEmailViaBrevo } from '@/utils/emailTemplates'
import { emailHighlight, emailLayout, emailLink, emailRows } from '@/utils/emailLayout'
import { ArtSalonInputs, ArtSalonResults } from '@/utils/artSalonCalculations'

// Create email template for art salon results
function createArtSalonAdminEmailTemplate(formData: ArtSalonInputs, results: ArtSalonResults): string {
  const { personalInfo, salonDetails, breakdown } = results

  // Les valeurs viennent du navigateur : toujours échappées
  const text = (value: unknown) => escapeHtml(String(value ?? ''))
  const euros = (value: number) => `${Number(value).toLocaleString('fr-FR')} €`
  const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

  return emailLayout({
    title: 'Nouvelle simulation',
    accent: "Salon d'art",
    sections: [
      {
        title: 'Informations personnelles',
        content: emailRows([
          ['Nom', `${text(personalInfo.firstName)} ${text(personalInfo.lastName)}`],
          ['Email', emailLink(text(personalInfo.email))],
          ['Téléphone', text(personalInfo.phone)],
        ]),
      },
      {
        title: 'Détails du salon',
        content: emailRows([
          ['Salon', text(salonDetails.name)],
          ['Formule', capitalize(text(salonDetails.formula))],
          ['Durée', `${text(salonDetails.days)} jours`],
          ['Personnes', text(salonDetails.persons)],
          ['Confort', capitalize(text(salonDetails.accommodationComfort))],
          ['Accompagnement pro', salonDetails.professionalSupport ? 'Oui' : 'Non'],
        ]),
      },
      {
        title: 'Détail des coûts',
        content: emailRows([
          ['Transport', euros(breakdown.transport)],
          ['Hébergement', euros(breakdown.accommodation)],
          ['Pass salon', euros(breakdown.pass)],
          ['Supplément confort', breakdown.comfortSupplement > 0 ? euros(breakdown.comfortSupplement) : ''],
        ]),
      },
    ],
    closing: emailHighlight('Total TTC', euros(breakdown.total)),
    footer: "Ce message est généré automatiquement depuis le simulateur de salon d'art.",
  })
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { formData, results }: {
      formData: ArtSalonInputs
      results: ArtSalonResults
    } = body

    // Send admin notification email with company info and calculation results
    await sendEmailViaBrevo(
      'teaminrealart@gmail.com',
      `Nouvelle simulation salon d'art - ${formData.firstName} ${formData.lastName}`,
      createArtSalonAdminEmailTemplate(formData, results)
    )

    console.log('✅ Art salon info sent to admin successfully')

    return NextResponse.json({ 
      success: true, 
      message: 'Art salon information sent successfully' 
    })

  } catch (error) {
    console.error('❌ Error sending art salon info:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to send art salon information' },
      { status: 500 }
    )
  }
} 