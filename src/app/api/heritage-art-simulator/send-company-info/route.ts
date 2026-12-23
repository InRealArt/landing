import { NextResponse } from 'next/server'
import { sendEmailViaBrevo, escapeHtml } from '@/utils/emailTemplates'
import { emailLayout, emailLink, emailList, emailNote, emailRows, emailText } from '@/utils/emailLayout'
import { calculateHeritageArtRecommendation } from '@/utils/heritageArtCalculations'
import { heritageArtRequestSchema } from '@/utils/heritageArtSimulatorSchema'
import { verifyRecaptchaToken } from '@/lib/recaptcha'

export async function POST(request: Request) {
  try {
    const parsed = heritageArtRequestSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ success: false, message: 'Données invalides' }, { status: 400 })
    }

    const { formData, recaptchaToken } = parsed.data
    // Envoi d'e-mails (dont un vers l'adresse saisie) : anti-robot (reCAPTCHA v3)
    if (!(await verifyRecaptchaToken(recaptchaToken))) {
      return NextResponse.json({ success: false, message: 'reCAPTCHA verification failed' }, { status: 403 })
    }

    // Recalcul côté serveur : les résultats envoyés par le navigateur ne sont pas repris
    const results = calculateHeritageArtRecommendation(formData)
    const { personalInfo } = results

    const name = `${escapeHtml(personalInfo.firstName)} ${escapeHtml(personalInfo.lastName)}`
    const profile: [string, string][] = [
      ['Profil patrimonial', escapeHtml(results.profil)],
      ['Objectif patrimonial', escapeHtml(results.objectif)],
    ]

    // Template for company notification
    const companyTemplate = emailLayout({
      title: 'Demande de contact',
      accent: 'Patrimoine & Art',
      sections: [
        {
          title: 'Informations du prospect',
          content: emailRows([
            ['Nom', name],
            ['Email', emailLink(escapeHtml(personalInfo.email))],
            ['Téléphone', escapeHtml(personalInfo.phone)],
          ]),
        },
        {
          title: 'Profil patrimonial',
          content: emailRows([
            ...profile,
            ['Allocation art recommandée', `${results.recommendation.artMoyenne} % (fourchette : ${results.recommendation.minArt} % - ${results.recommendation.maxArt} %)`],
          ]),
        },
        {
          title: 'Patrimoine actuel',
          content: emailRows([
            ['Immobilier', `${results.patrimoineActuel.immobilier} %`],
            ['Liquidités', `${results.patrimoineActuel.liquidites} %`],
            ['Produits financiers', `${results.patrimoineActuel.financier} %`],
            ['Biens tangibles', `${results.patrimoineActuel.tangibles} %`],
          ]),
        },
        {
          title: 'Prochaines étapes',
          content: emailList([
            'Contacter le prospect dans les 24h',
            'Présenter les solutions InRealArt adaptées à son profil',
            'Proposer un accompagnement personnalisé',
          ]),
        },
      ],
      closing: emailNote("<strong>Action requise :</strong> ce prospect souhaite être contacté par un expert pour discuter de l'intégration de l'art dans son patrimoine."),
      footer: 'Ce message est généré automatiquement depuis le simulateur patrimoine & art.',
    })

    // Template for user confirmation
    const userTemplate = emailLayout({
      title: 'Demande de contact',
      accent: 'Bien reçue',
      intro:
        emailText(`Bonjour ${name},`) +
        emailText("Nous avons bien reçu votre demande de contact suite à votre simulation d'intégration de l'art dans votre patrimoine."),
      sections: [
        {
          title: 'Récapitulatif de votre profil',
          content: emailRows([...profile, ['Allocation art recommandée', `${results.recommendation.artMoyenne} %`]]),
        },
        {
          title: 'Prochaines étapes',
          content:
            emailText('Un de nos experts en art et patrimoine vous contactera dans les <strong>24 heures</strong> pour :') +
            emailList([
              'Analyser en détail votre situation patrimoniale',
              "Vous présenter des solutions d'investissement artistique adaptées",
              'Répondre à toutes vos questions',
              'Vous accompagner dans vos démarches',
            ]),
        },
      ],
      closing:
        emailNote(`<strong>Nous vous appellerons au :</strong> ${escapeHtml(personalInfo.phone)}`) +
        emailText("En attendant, n'hésitez pas à explorer notre plateforme et découvrir nos œuvres d'art exclusives."),
      footer: "Votre partenaire pour l'art et le patrimoine.",
      contactEmail: 'teaminrealart@gmail.com',
    })

    // Send notification to company
    await sendEmailViaBrevo(
      'teaminrealart@gmail.com',
      `🎯 Demande contact patrimoine & art - ${personalInfo.firstName} ${personalInfo.lastName}`,
      companyTemplate
    )

    // Send confirmation to user
    await sendEmailViaBrevo(
      formData.email,
      'Demande de contact reçue - InRealArt',
      userTemplate
    )

    return NextResponse.json({
      success: true,
      message: 'Demande de contact envoyée avec succès'
    })

  } catch (error) {
    console.error('Erreur lors de l\'envoi de la demande de contact:', error)
    return NextResponse.json(
      { success: false, message: 'Erreur lors de l\'envoi de la demande de contact' },
      { status: 500 }
    )
  }
} 