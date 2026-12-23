import { FormData, LeaseResults, Comparison } from './pdfGenerator'
import { emailHighlight, emailLayout, emailLink, emailList, emailNote, emailRows, emailText } from './emailLayout'

// Les valeurs saisies par le visiteur sont échappées : elles ne doivent pas injecter de HTML dans l'e-mail
export const escapeHtml = (value: string | null | undefined): string =>
  (value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] as string)

// Coordonnées facultatives (IRA-18) : « Non renseigné » plutôt qu'une ligne vide
/** Échappe toutes les chaînes d'un objet de saisies avant insertion dans un gabarit HTML */
export const escapeFields = <T extends object>(fields: T): T =>
    Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, typeof value === 'string' ? escapeHtml(value) : value])) as T

const orNotProvided = (value: string | null | undefined): string => escapeHtml(value?.trim()) || 'Non renseigné'

/** Libellé court du prospect pour un sujet d'e-mail : entreprise, sinon e-mail, sinon téléphone */
export const contactLabel = (formData: Pick<FormData, 'company' | 'email' | 'phoneNumber'>): string =>
  formData.company?.trim() || formData.email?.trim() || formData.phoneNumber?.trim() || 'prospect anonyme'

// Montants et valeurs communes aux e-mails de leasing
const euro = (value: number) => `${value.toLocaleString('fr-FR')} €`

// User email template (sent to the client)
export const createUserEmailTemplate = (formData: FormData, leaseResults: LeaseResults, _comparison: Comparison, withPdf = true): string =>
    emailLayout({
        title: 'Votre simulation',
        accent: "Leasing d'œuvres d'art",
        intro: emailText('Bonjour,') + emailText("Merci d'avoir utilisé notre simulateur de leasing d'œuvres d'art. Voici le résumé de votre simulation :"),
        sections: [{
            title: 'Résultats de votre simulation',
            content: emailRows([
                ['Entreprise', orNotProvided(formData.company)],
                ['Valeur des œuvres', euro(formData.artworkValue)],
                ['Durée du bail', `${formData.leaseDuration} mois`],
                ['Loyer mensuel', euro(leaseResults.monthlyRent)],
                ['Économies fiscales', euro(leaseResults.taxSavings)],
            ]),
        }],
        closing:
            emailHighlight('Coût net après économies', euro(leaseResults.netCostAfterTax)) +
            emailNote(withPdf
                ? 'Vous trouverez en pièce jointe le rapport détaillé de votre simulation au format PDF.'
                : 'Nous vous enverrons le rapport détaillé de votre simulation au format PDF dans les plus brefs délais.') +
            emailText("Notre équipe d'experts est à votre disposition pour vous accompagner dans votre projet de leasing d'œuvres d'art. N'hésitez pas à nous contacter pour discuter de vos besoins spécifiques.") +
            emailText('Cordialement,<br /><strong>L\'équipe InRealArt</strong>'),
        footer: "Transformez votre environnement professionnel avec des œuvres d'art exceptionnelles.",
        contactEmail: 'teaminrealart@gmail.com',
    })

// Admin notification email template
export const createAdminEmailTemplate = (formData: FormData, leaseResults?: LeaseResults, comparison?: Comparison): string =>
    emailLayout({
        title: 'Nouvelle simulation',
        accent: 'Leasing',
        intro: emailText("Une nouvelle simulation de leasing d'œuvres d'art a été effectuée sur la plateforme."),
        sections: [
            {
                title: 'Informations du prospect',
                content: emailRows([
                    ['Entreprise', orNotProvided(formData.company)],
                    ['Email', formData.email?.trim() ? emailLink(escapeHtml(formData.email.trim())) : 'Non renseigné'],
                    ['Téléphone', orNotProvided(formData.phoneNumber)],
                    ['Valeur des œuvres', `${euro(formData.artworkValue)} (HT)`],
                    ['Durée souhaitée', `${formData.leaseDuration} mois`],
                    ["Taux d'imposition", `${formData.taxRate} %`],
                    ['Majoration premier loyer', formData.firstRentIncrease ? 'Oui' : 'Non'],
                ]),
            },
            ...(leaseResults && comparison ? [{
                title: 'Résultats de la simulation',
                content: emailRows([
                    ['Loyer mensuel', euro(leaseResults.monthlyRent)],
                    ['Premier loyer', euro(leaseResults.firstMonthRent)],
                    ['Montant total du bail', euro(leaseResults.totalLeaseAmount)],
                    ['Économies fiscales', euro(leaseResults.taxSavings)],
                    ['Coût net après fiscalité', euro(leaseResults.netCostAfterTax)],
                    ['Économies vs achat direct', euro(Math.abs(comparison.savings))],
                ]),
            }] : []),
            {
                title: 'Actions suggérées',
                content: emailList([
                    'Contacter le prospect dans les 24h',
                    `Le client a reçu sa simulation par email${leaseResults ? ' avec le PDF' : ''}`,
                    'Préparer une proposition commerciale personnalisée',
                    'Programmer un rendez-vous de suivi',
                ]),
            },
        ],
        closing: emailNote('<strong>Action recommandée :</strong> contacter ce prospect rapidement car il a manifesté un intérêt concret pour nos services de leasing.'),
        footer: 'Notification automatique du simulateur de leasing.',
    })

// Fallback email template (when PDF generation fails)
export const createFallbackUserEmailTemplate = (formData: FormData, leaseResults: LeaseResults, comparison: Comparison): string =>
    createUserEmailTemplate(formData, leaseResults, comparison, false)

// Email service function
// Game registration email templates
export const createGameRegistrationUserTemplate = (name: string, artworkName: string, language: string) => {
  if (language === 'fr') {
    return {
        subject: `Confirmation de participation - ${artworkName}`,
        html: `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>Confirmation de participation</title>
            <style>
                body {
                    font-family: 'Arial', sans-serif;
                    line-height: 1.6;
                    color: #333;
                    margin: 0;
                    padding: 0;
                    background-color: #f8f9fa;
                }
                .container {
                    max-width: 600px;
                    margin: 0 auto;
                    padding: 20px;
                    background-color: white;
                }
                .header {
                    background: linear-gradient(135deg, #8a6d40 0%, #6e5530 100%);
                    color: white;
                    padding: 30px 20px;
                    text-align: center;
                    border-radius: 8px 8px 0 0;
                }
                .content {
                    padding: 30px 20px;
                }
                .footer {
                    background-color: #1f2937;
                    color: white;
                    padding: 20px;
                    text-align: center;
                    border-radius: 0 0 8px 8px;
                    font-size: 12px;
                }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>🎨 Confirmation de participation</h1>
                </div>
                <div class="content">
                    <p>Bonjour ${name},</p>
                    <p>Nous avons bien reçu votre inscription pour gagner l'œuvre "${artworkName}".</p>
                    <p>Nous vous contacterons bientôt avec plus de détails sur le concours.</p>
                    <p>Cordialement,<br>L'équipe InRealArt</p>
                </div>
                <div class="footer">
                    <p><strong>InRealArt</strong></p>
                    <p>Email: teaminrealart@gmail.com</p>
                </div>
            </div>
        </body>
        </html>
      `
    };
  }

  return {
    subject: `Participation Confirmation - ${artworkName}`,
    html: `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Participation Confirmation</title>
        <style>
            body {
                font-family: 'Arial', sans-serif;
                line-height: 1.6;
                color: #333;
                margin: 0;
                padding: 0;
                background-color: #f8f9fa;
            }
            .container {
                max-width: 600px;
                margin: 0 auto;
                padding: 20px;
                background-color: white;
            }
            .header {
                background: linear-gradient(135deg, #8a6d40 0%, #6e5530 100%);
                color: white;
                padding: 30px 20px;
                text-align: center;
                border-radius: 8px 8px 0 0;
            }
            .content {
                padding: 30px 20px;
            }
            .footer {
                background-color: #1f2937;
                color: white;
                padding: 20px;
                text-align: center;
                border-radius: 0 0 8px 8px;
                font-size: 12px;
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🎨 Participation Confirmation</h1>
            </div>
            <div class="content">
                <p>Hello ${name},</p>
                <p>We have received your registration to win "${artworkName}".</p>
                <p>We will contact you soon with more details about the contest.</p>
                <p>Best regards,<br>The InRealArt Team</p>
            </div>
            <div class="footer">
                <p><strong>InRealArt</strong></p>
                <p>Email: teaminrealart@gmail.com</p>
            </div>
        </div>
    </body>
    </html>
  `
  };
};

export const createGameRegistrationAdminTemplate = (name: string, email: string, phone: string, artworkName: string, language: string) => {
  if (language === 'fr') {
    return {
        subject: `Nouvelle participation au concours - ${artworkName}`,
        html: `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>Nouvelle participation au concours</title>
            <style>
                body {
                    font-family: 'Arial', sans-serif;
                    line-height: 1.6;
                    color: #333;
                    margin: 0;
                    padding: 0;
                    background-color: #f8f9fa;
                }
                .container {
                    max-width: 600px;
                    margin: 0 auto;
                    padding: 20px;
                    background-color: white;
                }
                .header {
                    background: linear-gradient(135deg, #8a6d40 0%, #6e5530 100%);
                    color: white;
                    padding: 30px 20px;
                    text-align: center;
                    border-radius: 8px 8px 0 0;
                }
                .content {
                    padding: 30px 20px;
                }
                .info-box {
                    background-color: #f8f9fa;
                    border: 1px solid #dee2e6;
                    border-radius: 8px;
                    padding: 20px;
                    margin: 20px 0;
                }
                .footer {
                    background-color: #1f2937;
                    color: white;
                    padding: 20px;
                    text-align: center;
                    border-radius: 0 0 8px 8px;
                    font-size: 12px;
                }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>🎨 Nouvelle participation au concours</h1>
                </div>
                <div class="content">
                    <div class="info-box">
                        <h3>Détails du participant</h3>
                        <ul>
                            <li><strong>Nom:</strong> ${name}</li>
                            <li><strong>Email:</strong> ${email}</li>
                            <li><strong>Téléphone:</strong> ${phone}</li>
                            <li><strong>Œuvre:</strong> ${artworkName}</li>
                        </ul>
                    </div>
                </div>
                <div class="footer">
                    <p><strong>InRealArt</strong></p>
                    <p>Généré le ${new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} à ${new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris' })}</p>
                </div>
            </div>
        </body>
        </html>
      `
    };
  }

  return {
    subject: `New Contest Participation - ${artworkName}`,
    html: `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>New Contest Participation</title>
        <style>
            body {
                font-family: 'Arial', sans-serif;
                line-height: 1.6;
                color: #333;
                margin: 0;
                padding: 0;
                background-color: #f8f9fa;
            }
            .container {
                max-width: 600px;
                margin: 0 auto;
                padding: 20px;
                background-color: white;
            }
            .header {
                background: linear-gradient(135deg, #8a6d40 0%, #6e5530 100%);
                color: white;
                padding: 30px 20px;
                text-align: center;
                border-radius: 8px 8px 0 0;
            }
            .content {
                padding: 30px 20px;
            }
            .info-box {
                background-color: #f8f9fa;
                border: 1px solid #dee2e6;
                border-radius: 8px;
                padding: 20px;
                margin: 20px 0;
            }
            .footer {
                background-color: #1f2937;
                color: white;
                padding: 20px;
                text-align: center;
                border-radius: 0 0 8px 8px;
                font-size: 12px;
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🎨 New Contest Participation</h1>
            </div>
            <div class="content">
                <div class="info-box">
                    <h3>Participant Details</h3>
                    <ul>
                        <li><strong>Name:</strong> ${name}</li>
                        <li><strong>Email:</strong> ${email}</li>
                        <li><strong>Phone:</strong> ${phone}</li>
                        <li><strong>Artwork:</strong> ${artworkName}</li>
                    </ul>
                </div>
            </div>
            <div class="footer">
                <p><strong>InRealArt</strong></p>
                <p>Generated on ${new Date().toLocaleDateString('en-US', { timeZone: 'Europe/Paris' })} at ${new Date().toLocaleTimeString('en-US', { timeZone: 'Europe/Paris' })}</p>
            </div>
        </div>
    </body>
    </html>
  `
  };
};

export async function sendEmailViaBrevo(to: string, subject: string, htmlContent: string, attachments?: any[]) {
    const brevoApiKey = process.env.BREVO_API_KEY

    if (!brevoApiKey) {
        throw new Error('BREVO_API_KEY not configured')
    }

    const emailData = {
        sender: {
            name: "InRealArt",
            email: "teaminrealart@gmail.com"
        },
        to: [{ email: to }],
        subject: subject,
        htmlContent: htmlContent,
        ...(attachments && attachments.length > 0 && { attachment: attachments })
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'api-key': brevoApiKey
        },
        body: JSON.stringify(emailData)
    })

    if (!response.ok) {
        const errorData = await response.json()
        throw new Error(`Brevo API error: ${errorData.message || response.statusText}`)
    }

    return response.json()
} 