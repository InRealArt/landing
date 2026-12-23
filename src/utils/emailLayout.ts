// Mise en page commune des e-mails, alignée sur les mails galerie et candidature artiste.
// Tableaux et styles en ligne uniquement : les clients mail gèrent mal flex et <style>.
// Les valeurs reçues ici sont insérées telles quelles : l'appelant les échappe.

const GOLD = '#b89c72'
const DARK = '#131313'
const LIGHT = '#f5f0e8'
const GRAY = '#888888'
const RULE = '#e8e0d0'

export const emailLink = (email: string) =>
  `<a href="mailto:${email}" style="color:${GOLD};text-decoration:none;">${email}</a>`

/** Lignes « libellé / valeur » ; une valeur vide masque sa ligne */
export const emailRows = (rows: [label: string, value: string | number | null | undefined][]) =>
  `<table width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">${rows
    .filter(([, value]) => value !== '' && value !== null && value !== undefined)
    .map(([label, value]) => `
      <tr>
        <td width="200" style="width:200px;padding:8px 16px 8px 0;color:${GRAY};font-size:11px;text-transform:uppercase;letter-spacing:0.12em;vertical-align:top;">${label}</td>
        <td style="padding:8px 0;color:#222222;font-size:13px;vertical-align:top;">${value}</td>
      </tr>`)
    .join('')}</table>`

export const emailText = (html: string) =>
  `<p style="margin:0 0 16px;font-size:13px;line-height:1.7;color:#222222;">${html}</p>`

export const emailList = (items: string[]) =>
  `<ul style="margin:0 0 16px;padding:0 0 0 18px;font-size:13px;line-height:1.9;color:#222222;">${items.map(item => `<li>${item}</li>`).join('')}</ul>`

/** Section numérotée ; le numéro suit l'ordre d'appel dans emailLayout */
export interface EmailSection {
  title: string
  content: string
}

/** Chiffre clé mis en avant sur fond crème */
export const emailHighlight = (label: string, value: string) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background-color:${LIGHT};margin:0 0 32px;">
    <tr>
      <td style="padding:16px 20px;font-size:10px;text-transform:uppercase;letter-spacing:0.25em;color:${DARK};font-weight:700;">${label}</td>
      <td align="right" style="padding:16px 20px;font-family:Georgia,serif;font-style:italic;font-size:24px;color:${GOLD};">${value}</td>
    </tr>
  </table>`

/** Encadré d'information (pièce jointe, action attendue…) */
export const emailNote = (html: string) =>
  `<div style="border-left:2px solid ${GOLD};padding:4px 0 4px 16px;margin:0 0 24px;font-size:13px;line-height:1.7;color:#222222;">${html}</div>`

const renderSection = ({ title, content }: EmailSection, index: number) => `
  <div style="margin-bottom:32px;">
    <div style="border-bottom:1px solid ${RULE};padding-bottom:10px;margin-bottom:16px;">
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <tr>
          <td style="vertical-align:baseline;padding:0 12px 0 0;font-family:Georgia,serif;font-style:italic;color:${GOLD};font-size:22px;">${String(index + 1).padStart(2, '0')}</td>
          <td style="vertical-align:baseline;padding:0;font-size:10px;text-transform:uppercase;letter-spacing:0.25em;color:${DARK};font-weight:700;">${title}</td>
        </tr>
      </table>
    </div>
    ${content}
  </div>`

interface EmailLayoutOptions {
  /** Titre sur deux lignes : la seconde est en or */
  title: string
  accent: string
  intro?: string
  sections: EmailSection[]
  /** Contenu libre après les sections */
  closing?: string
  /** Phrase du pied de page */
  footer: string
  contactEmail?: string
}

export function emailLayout({ title, accent, intro = '', sections, closing = '', footer, contactEmail }: EmailLayoutOptions): string {
  const date = new Date().toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Paris',
  })

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} ${accent} — InRealArt</title>
</head>
<body style="margin:0;padding:0;background-color:#f9f5ee;font-family:Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f9f5ee;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="620" cellpadding="0" cellspacing="0" style="max-width:620px;width:100%;">
          <tr>
            <td style="background-color:${DARK};padding:40px 40px 32px;">
              <div style="border-bottom:1px solid ${GOLD};padding-bottom:24px;margin-bottom:24px;">
                <p style="margin:0 0 6px;font-size:9px;text-transform:uppercase;letter-spacing:0.3em;color:${GOLD};">InRealArt</p>
                <h1 style="margin:0;font-family:Georgia,serif;font-style:italic;font-weight:400;font-size:32px;color:#ffffff;line-height:1.2;">${title}<br /><em style="color:${GOLD};">${accent}</em></h1>
              </div>
              <p style="margin:0;font-size:11px;color:${GRAY};text-transform:uppercase;letter-spacing:0.15em;">${date}</p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;padding:40px 40px 16px;">
              ${intro ? `<div style="margin-bottom:32px;">${intro}</div>` : ''}
              ${sections.map(renderSection).join('')}
              ${closing}
            </td>
          </tr>
          <tr>
            <td style="background-color:${LIGHT};padding:24px 40px;border-top:1px solid ${RULE};">
              <p style="margin:0 0 4px;font-size:10px;text-transform:uppercase;letter-spacing:0.2em;color:${DARK};font-weight:700;">InRealArt</p>
              <p style="margin:0;font-size:11px;color:${GRAY};">${footer}</p>
              <p style="margin:8px 0 0;font-size:11px;">
                <a href="https://www.inrealart.com" style="color:${GOLD};text-decoration:none;">inrealart.com</a>${contactEmail ? ` &nbsp;·&nbsp; ${emailLink(contactEmail)}` : ''}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}
