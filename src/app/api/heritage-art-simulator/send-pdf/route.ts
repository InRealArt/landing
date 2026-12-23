import { NextResponse } from 'next/server'
import jsPDF from 'jspdf'
import { sendEmailViaBrevo, escapeHtml } from '@/utils/emailTemplates'
import { emailHighlight, emailLayout, emailLink, emailNote, emailRows, emailText } from '@/utils/emailLayout'
import { type HeritageArtResults, calculateHeritageArtRecommendation } from '@/utils/heritageArtCalculations'
import { heritageArtRequestSchema } from '@/utils/heritageArtSimulatorSchema'
import { verifyRecaptchaToken } from '@/lib/recaptcha'



// Mail envoyé au visiteur ; withPdf = false quand la génération du PDF a échoué
function createHeritageArtUserEmailTemplate(results: HeritageArtResults, withPdf = true): string {
  const { personalInfo, recommendation, profil, objectif, repartitionAjustee } = results

  return emailLayout({
    title: 'Votre simulation',
    accent: 'Patrimoine & Art',
    intro:
      emailText(`Bonjour ${escapeHtml(personalInfo.firstName)} ${escapeHtml(personalInfo.lastName)},`) +
      emailText(`Merci d'avoir utilisé notre simulateur d'intégration de l'art dans un patrimoine. ${withPdf
        ? 'Vous trouverez en pièce jointe votre simulation détaillée au format PDF.'
        : 'Voici le détail de votre simulation :'}`),
    sections: [
      {
        title: 'Résumé de votre simulation',
        content: emailRows([
          ['Profil patrimonial', escapeHtml(profil)],
          ['Objectif patrimonial', escapeHtml(objectif)],
          ['Recommandation', withPdf
            ? `${recommendation.minArt} % à ${recommendation.maxArt} % d'allocation artistique`
            : escapeHtml(recommendation.texte)],
        ]),
      },
      ...(withPdf ? [] : [{
        title: 'Répartition recommandée',
        content: emailRows([
          ['Immobilier', `${repartitionAjustee.immobilier} %`],
          ['Liquidités', `${repartitionAjustee.liquidites} %`],
          ['Produits financiers', `${repartitionAjustee.financier} %`],
          ['Biens tangibles', `${repartitionAjustee.tangibles} %`],
          ['Art recommandé', `${repartitionAjustee.art} %`],
        ]),
      }]),
    ],
    closing:
      emailHighlight('Allocation recommandée', `${recommendation.artMoyenne} %`) +
      emailNote(withPdf
        ? '<strong>Votre simulation détaillée est disponible en pièce jointe.</strong> Elle contient tous les détails avec la répartition recommandée de votre patrimoine.'
        : '<strong>Simulation PDF en cours d\'envoi.</strong> Vous recevrez votre simulation détaillée au format PDF dans un email séparé sous peu.') +
      emailText("Cette simulation est calculée sur la base des informations que vous avez fournies. Pour une demande personnalisée ou des questions spécifiques, n'hésitez pas à nous contacter."),
    footer: "Votre partenaire pour l'art et le patrimoine.",
    contactEmail: 'teaminrealart@gmail.com',
  })
}

// Notification à l'équipe après l'envoi du PDF
function createHeritageArtAdminEmailTemplate(results: HeritageArtResults): string {
  const { personalInfo, recommendation } = results

  return emailLayout({
    title: 'Nouvelle simulation',
    accent: 'Patrimoine & Art',
    sections: [
      {
        title: 'Informations du prospect',
        content: emailRows([
          ['Nom', `${escapeHtml(personalInfo.firstName)} ${escapeHtml(personalInfo.lastName)}`],
          ['Email', emailLink(escapeHtml(personalInfo.email))],
          ['Téléphone', escapeHtml(personalInfo.phone)],
        ]),
      },
      {
        title: 'Profil patrimonial',
        content: emailRows([
          ['Profil', escapeHtml(results.profil)],
          ['Objectif', escapeHtml(results.objectif)],
          ['Fourchette art', `${recommendation.minArt} % - ${recommendation.maxArt} %`],
        ]),
      },
    ],
    closing: emailHighlight('Allocation art recommandée', `${recommendation.artMoyenne} %`),
    footer: 'Ce message est généré automatiquement depuis le simulateur patrimoine & art.',
  })
}

// Load font function (async)
async function loadBricolageGrotesqueFont(doc: any): Promise<string> {
  try {
    console.log('🔍 Loading Bricolage Grotesque fonts...')

    if (typeof window === 'undefined') {
      // Server-side: Use Node.js file system
      const { readFileSync } = await import('fs')
      const { join } = await import('path')

      // Load Regular font
      const regularFontPath = join(process.cwd(), 'public', 'fonts', 'BricolageGrotesque-Regular.ttf')
      const regularFontBuffer = readFileSync(regularFontPath)
      const regularFontBase64 = regularFontBuffer.toString('base64')

      // Load Bold font
      const boldFontPath = join(process.cwd(), 'public', 'fonts', 'BricolageGrotesque-SemiBold.ttf')
      const boldFontBuffer = readFileSync(boldFontPath)
      const boldFontBase64 = boldFontBuffer.toString('base64')

      // Add fonts to jsPDF
      doc.addFileToVFS('BricolageGrotesque-Regular.ttf', regularFontBase64)
      doc.addFont('BricolageGrotesque-Regular.ttf', 'BricolageGrotesque', 'normal')

      doc.addFileToVFS('BricolageGrotesque-Bold.ttf', boldFontBase64)
      doc.addFont('BricolageGrotesque-Bold.ttf', 'BricolageGrotesque', 'bold')

      console.log('✅ Bricolage Grotesque fonts loaded successfully!')
      return 'BricolageGrotesque'
    } else {
      // Client-side fallback
      console.log('❌ Client-side not supported, using Times')
      return 'times'
    }
  } catch (error) {
    console.log('❌ Failed to load fonts, using Times:', error)
    return 'times'
  }
}

// Generate PDF for heritage art results
async function generateHeritageArtPDF(results: HeritageArtResults, _formData: any): Promise<Buffer> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })

  console.log('✅ Generating Heritage Art PDF')
  const fontFamily = await loadBricolageGrotesqueFont(doc)

  // Set up the document
  let yPosition = 30
  const pageWidth = doc.internal.pageSize.width
  const pageHeight = doc.internal.pageSize.height
  const margin = 20
  const contentWidth = pageWidth - (margin * 2)

  // Light warm background (#faf8f4)
  doc.setFillColor(250, 248, 244)
  doc.rect(0, 0, pageWidth, pageHeight, 'F')

  // Main title - gold color (#b89c72)
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(32)
  doc.setTextColor(184, 156, 114)
  doc.text('Simulateur - Patrimoine & Art', pageWidth / 2, 20, { align: 'center' })

  yPosition = 45

  // Helper function to create section box
  const createSectionBox = (x: number, y: number, width: number, height: number, title: string) => {
    // Box background
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.5)
    doc.roundedRect(x, y, width, height, 3, 3, 'FD')

    // Section title
    doc.setFont(fontFamily, 'bold')
    doc.setFontSize(14)
    doc.setTextColor(51, 51, 51)
    doc.text(title, x + 5, y + 8)

    return y + 15 // Return starting position for content
  }

  // Helper function to add key-value pair
  const addKeyValue = (x: number, y: number, key: string, value: string) => {
    doc.setFont(fontFamily, 'normal')
    doc.setFontSize(10)
    doc.setTextColor(102, 102, 102)
    doc.text(key, x, y)

    doc.setFont(fontFamily, 'normal')
    doc.setTextColor(51, 51, 51)
    doc.setFontSize(10)
    doc.text(value, margin + contentWidth - 15, y, { align: 'right' })
  }

  // Personal Information Section
  let sectionY = createSectionBox(margin, yPosition, contentWidth, 30, 'Informations personnelles')
  addKeyValue(margin + 5, sectionY, 'Nom :', `${results.personalInfo.firstName} ${results.personalInfo.lastName}`)
  addKeyValue(margin + 5, sectionY + 4, 'Email :', results.personalInfo.email)
  addKeyValue(margin + 5, sectionY + 8, 'Téléphone :', results.personalInfo.phone)

  // Hauteur + 8 mm d'écart : l'ensemble doit tenir sur une page A4 (297 mm), pied de page compris
  yPosition += 38

  // Profile Section
  sectionY = createSectionBox(margin, yPosition, contentWidth, 25, 'Profil patrimonial')
  addKeyValue(margin + 5, sectionY, 'Profil :', results.profil)
  addKeyValue(margin + 5, sectionY + 4, 'Objectif patrimonial :', results.objectif)

  yPosition += 33

  // Recommendation Section
  sectionY = createSectionBox(margin, yPosition, contentWidth, 25, 'Recommandation')
  addKeyValue(margin + 5, sectionY, 'Fourchette recommandée :', `${results.recommendation.minArt}% - ${results.recommendation.maxArt}%`)
  addKeyValue(margin + 5, sectionY + 4, 'Part d\'art recommandée :', `${results.recommendation.artMoyenne}%`)

  yPosition += 33

  // Current Distribution Section
  sectionY = createSectionBox(margin, yPosition, contentWidth, 35, 'Répartition actuelle du patrimoine')
  addKeyValue(margin + 5, sectionY, 'Immobilier :', `${results.patrimoineActuel.immobilier}%`)
  addKeyValue(margin + 5, sectionY + 4, 'Liquidités :', `${results.patrimoineActuel.liquidites}%`)
  addKeyValue(margin + 5, sectionY + 8, 'Produits financiers :', `${results.patrimoineActuel.financier}%`)
  addKeyValue(margin + 5, sectionY + 12, 'Biens tangibles :', `${results.patrimoineActuel.tangibles}%`)

  yPosition += 43

  // Recommended Distribution Section
  sectionY = createSectionBox(margin, yPosition, contentWidth, 45, 'Répartition recommandée')
  addKeyValue(margin + 5, sectionY, 'Immobilier :', `${results.repartitionAjustee.immobilier}%`)
  addKeyValue(margin + 5, sectionY + 4, 'Liquidités :', `${results.repartitionAjustee.liquidites}%`)
  addKeyValue(margin + 5, sectionY + 8, 'Produits financiers :', `${results.repartitionAjustee.financier}%`)
  addKeyValue(margin + 5, sectionY + 12, 'Biens tangibles :', `${results.repartitionAjustee.tangibles}%`)

  // Highlight art allocation with gold line and text
  doc.setDrawColor(184, 156, 114) // Gold line
  doc.setLineWidth(1)
  doc.line(margin + 5, sectionY + 18, margin + contentWidth - 5, sectionY + 18)
  
  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(12)
  doc.setTextColor(184, 156, 114) // Gold text for art
  doc.text('ART RECOMMANDÉ :', margin + 5, sectionY + 24)
  doc.text(`${results.repartitionAjustee.art}%`, margin + contentWidth - 15, sectionY + 24, { align: 'right' })

  yPosition += 55

  // Footer
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(102, 102, 102)
  doc.text('Cette simulation a été générée par le simulateur InRealArt - www.inrealart.com', pageWidth / 2, yPosition, { align: 'center' })
  doc.text(`Créé le ${new Date().toLocaleDateString('fr-FR')}`, pageWidth / 2, yPosition + 4, { align: 'center' })

  return Buffer.from(doc.output('arraybuffer'))
}

export async function POST(request: Request) {
  try {
    const parsed = heritageArtRequestSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ success: false, message: 'Données invalides' }, { status: 400 })
    }

    const { formData, recaptchaToken } = parsed.data
    // Envoi d'un e-mail vers l'adresse saisie : anti-robot (reCAPTCHA v3)
    if (!(await verifyRecaptchaToken(recaptchaToken))) {
      return NextResponse.json({ success: false, message: 'reCAPTCHA verification failed' }, { status: 403 })
    }

    // Recalcul côté serveur : les résultats envoyés par le navigateur ne sont pas repris
    const results = calculateHeritageArtRecommendation(formData)
    const { personalInfo } = results

    // Generate PDF
    let pdfBuffer: Buffer
    let fallbackTemplate: string

    try {
      pdfBuffer = await generateHeritageArtPDF(results, formData)
      
      // Send email with PDF attachment
      const emailTemplate = createHeritageArtUserEmailTemplate(results)
      
      // Create PDF attachment
      const pdfAttachment = {
        name: `Simulation-Patrimoine-Art-${`${formData.firstName}-${formData.lastName}`.replace(/[^\p{L}\p{N}-]+/gu, '-')}-${new Date().toISOString().split('T')[0]}.pdf`,
        content: pdfBuffer.toString('base64')
      }

      await sendEmailViaBrevo(
        formData.email,
        'Votre simulation patrimoine & art - InRealArt',
        emailTemplate,
        [pdfAttachment]
      )

      // Send notification to company
      const companyTemplate = createHeritageArtAdminEmailTemplate(results)

      await sendEmailViaBrevo(
        'teaminrealart@gmail.com',
        `Nouvelle simulation patrimoine & art - ${personalInfo.firstName} ${personalInfo.lastName}`,
        companyTemplate
      )

      return NextResponse.json({
        success: true,
        message: 'Simulation sent successfully. PDF will be sent separately.'
      })

    } catch (pdfError) {
      console.error('PDF generation failed:', pdfError)
      
      // Fallback: send detailed email without PDF
      fallbackTemplate = createHeritageArtUserEmailTemplate(results, false)
      
      await sendEmailViaBrevo(
        formData.email,
        'Votre simulation patrimoine & art - InRealArt',
        fallbackTemplate
      )

      return NextResponse.json({
        success: true,
        message: 'Simulation sent successfully. PDF will be sent separately.'
      })
    }

  } catch (error) {
    console.error('Erreur lors de l\'envoi de la simulation:', error)
    return NextResponse.json(
      { success: false, message: 'Erreur lors de l\'envoi de la simulation' },
      { status: 500 }
    )
  }
} 