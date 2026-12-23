import { NextResponse } from 'next/server';
import { z } from 'zod';
import { escapeHtml, sendEmailViaBrevo } from '@/utils/emailTemplates';
import { verifyRecaptchaToken } from '@/lib/recaptcha';
import { games, isGameOpen } from '@/data/games';
import { createGameRegistrationUserTemplate, createGameRegistrationAdminTemplate } from '@/utils/emailTemplates';
import { addContactToBrevo } from '@/utils/brevoService';

// Schema for request validation
const registrationSchema = z.object({
  email: z.string().trim().email().max(254),
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().min(1).max(30),
  gameSlug: z.string().max(100),
  language: z.enum(['fr', 'en']),
  recaptchaToken: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const validatedData = registrationSchema.parse(body);
    const { email, name, phone, gameSlug, language, recaptchaToken } = validatedData;

    if (!(await verifyRecaptchaToken(recaptchaToken))) {
      return NextResponse.json({ error: 'reCAPTCHA verification failed' }, { status: 403 });
    }

    // L'œuvre et la liste Brevo viennent du serveur, jamais du navigateur
    const game = games.find((g) => g.slug === gameSlug);
    if (!game || !isGameOpen(game)) {
      return NextResponse.json({ error: 'Game closed' }, { status: 403 });
    }
    const { brevoListIdFr, brevoListIdEn } = game;
    const artworkName = game.artwork.name;

    // Determine which list ID to use based on language
    const brevoListId = language === 'en' ? brevoListIdEn : brevoListIdFr;

    try {
      // Add contact to game-specific Brevo list
      const brevoResult = await addContactToBrevo({
        email,
        listId: brevoListId,
        language,
        source: `Game Contest - ${artworkName}`,
        firstName: name.split(' ')[0] || '',
        lastName: name.split(' ').slice(1).join(' ') || '',
        additionalAttributes: {
          GAME_SLUG: gameSlug,
          PHONE: phone
        }
      });

      if (!brevoResult.success) {
        console.warn('Failed to add contact to Brevo list:', brevoResult.message);
        // Continue with emails even if Brevo list addition fails
      } else {
        console.log('Contact added to Brevo list successfully');
      }

      // Send confirmation email to user
      const userEmailContent = createGameRegistrationUserTemplate(escapeHtml(name), artworkName, language);
      await sendEmailViaBrevo(
        email,
        userEmailContent.subject,
        userEmailContent.html
      );
      console.log('User confirmation email sent successfully');

      // Send notification email to admin
      const adminEmailContent = createGameRegistrationAdminTemplate(escapeHtml(name), escapeHtml(email), escapeHtml(phone), artworkName, language);
      await sendEmailViaBrevo(
        process.env.ADMIN_EMAIL || 'teaminrealart@gmail.com',
        adminEmailContent.subject,
        adminEmailContent.html
      );
      console.log('Admin notification email sent successfully');
    } catch (emailError) {
      console.error('Error sending emails:', emailError);
      throw new Error('Failed to send emails');
    }

    return NextResponse.json(
      { message: language === 'fr' ? 'Inscription réussie' : 'Registration successful' },
      { status: 200 }
    );
  } catch (error) {
    console.error('Registration error:', error);
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid data provided' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
