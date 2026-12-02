/** Account emails: welcome, set password, password reset and changed, and the admin new-signup notice. Server only. */
import { COMPANY_INFO } from '@/lib/constants/company';
import { getFooterContactCta } from './shared';

export interface WelcomeEmailTranslations {
  subject: string;
  greeting: string;
  customerWelcomeMessage: string;
  contractorWelcomeMessage: string;
  bothWelcomeMessage: string;
  nextSteps: string;
  customerNextSteps: string;
  contractorNextSteps: string;
  bothNextSteps: string;
  /** Base URL for the app (e.g. https://houseproshub.com). Used for CTA button link. */
  siteUrl?: string;
  footer: {
    companyName: string;
    contactInfo: string;
    unsubscribe: string;
  };
}

export interface WelcomeEmailData {
  firstName: string;
  lastName: string;
  email: string;
  userType: 'customer' | 'contractor' | 'realtor' | 'installer' | 'handyman' | 'both';
}

export interface SetPasswordEmailTranslations {
  subject: string;
  greeting: string;
  body: string;
  cta: string;
  footer: {
    companyName: string;
    contactInfo: string;
    unsubscribe: string;
  };
}

export interface NewSignupAdminNotificationData {
  type: 'customer' | 'contractor' | 'realtor' | 'installer' | 'handyman' | 'business';
  /** For customer/contractor/realtor: full name. For business: business name. */
  name: string;
  email: string;
  /** Optional: phone (customer/contractor/realtor). */
  phone?: string | null;
}

/**
 * Generate HTML email for admin: new customer, new contractor signup, or new business added.
 */
export function generateNewSignupAdminNotification(data: NewSignupAdminNotificationData): string {
  const title =
    data.type === 'customer'
      ? 'New customer signed up'
      : data.type === 'contractor'
        ? 'New contractor signed up'
        : data.type === 'realtor'
          ? 'New realtor signed up'
          : data.type === 'installer'
            ? 'New installer signed up'
            : data.type === 'handyman'
              ? 'New handyman signed up'
              : 'New business added';
  const typeLabel =
    data.type === 'customer'
      ? 'Customer'
      : data.type === 'contractor'
        ? 'Contractor'
        : data.type === 'realtor'
          ? 'Realtor'
          : data.type === 'installer'
            ? 'Installer'
            : data.type === 'handyman'
              ? 'Handyman'
              : 'Business';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px solid #000000; border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="padding: 20px; background-color: #ffffff; border-bottom: 2px solid #000000; text-align: center;">
              <img src="https://houseproshub.com/hph-logo-2.3.png" alt="House Pros Hub" height="48" style="display:block;margin:0 auto 12px auto;max-height:48px;max-width:200px;" /><h1 style="margin: 0; font-size: 24px; font-weight: bold; color: #000000;">${title}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 30px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 15px; color: #333;">
                <tr>
                  <td style="padding: 8px 0;"><strong>Type:</strong></td>
                  <td style="padding: 8px 0;">${typeLabel}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0;"><strong>Name:</strong></td>
                  <td style="padding: 8px 0;">${data.name}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0;"><strong>Email:</strong></td>
                  <td style="padding: 8px 0;">${data.email}</td>
                </tr>
                ${data.phone ? `
                <tr>
                  <td style="padding: 8px 0;"><strong>Phone:</strong></td>
                  <td style="padding: 8px 0;">${data.phone}</td>
                </tr>
                ` : ''}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 16px; background-color: #f9fafb; border-top: 2px solid #e5e7eb; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #666;">House Pros Hub – Admin notification</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Generate HTML email template for welcome email
 */
export function generateWelcomeEmail(
  userData: WelcomeEmailData,
  translations: WelcomeEmailTranslations
): string {
  // Determine welcome message and next steps based on user type
  let welcomeMessage: string;
  let nextStepsContent: string;
  
  switch (userData.userType) {
    case 'customer':
      welcomeMessage = translations.customerWelcomeMessage;
      nextStepsContent = translations.customerNextSteps;
      break;
    case 'contractor':
      welcomeMessage = translations.contractorWelcomeMessage;
      nextStepsContent = translations.contractorNextSteps;
      break;
    case 'realtor':
    case 'installer':
    case 'handyman':
      welcomeMessage = translations.contractorWelcomeMessage;
      nextStepsContent = translations.contractorNextSteps;
      break;
    case 'both':
      welcomeMessage = translations.bothWelcomeMessage;
      nextStepsContent = translations.bothNextSteps;
      break;
    default:
      welcomeMessage = translations.customerWelcomeMessage;
      nextStepsContent = translations.customerNextSteps;
  }

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${translations.subject}</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px solid #000000; border-radius: 8px; overflow: hidden;">
          <!-- Header -->
          <tr>
            <td style="padding: 20px; background-color: #ffffff; border-bottom: 2px solid #000000; text-align: center;">
              <img src="https://houseproshub.com/hph-logo-2.3.png" alt="House Pros Hub" height="56" style="display:block;margin:0 auto;max-height:56px;max-width:240px;" />
            </td>
          </tr>
          
          <!-- Content -->
          <tr>
            <td style="padding: 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${translations.greeting} ${userData.firstName},</p>
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${welcomeMessage}</p>
              
              <!-- Next Steps Section -->
              <div style="margin: 30px 0;">
                <h2 style="margin: 0 0 15px 0; font-size: 18px; font-weight: bold; color: #000;">${translations.nextSteps}</h2>
                <div style="padding: 20px; background-color: #f9fafb; border: 2px solid #000000; border-radius: 4px;">
                  <div style="font-size: 16px; color: #333; line-height: 1.6;">
                    ${nextStepsContent}
                  </div>
                </div>
                ${translations.siteUrl ? `
                <table cellpadding="0" cellspacing="0" style="margin: 20px 0 0 0;">
                  <tr>
                    <td style="border-radius: 8px; background-color: #000000; padding: 0;">
                      <a href="${translations.siteUrl}/businesslist" style="display: inline-block; padding: 14px 28px; color: #ffffff; font-size: 16px; font-weight: bold; text-decoration: none;">GO SEE THE PROS</a>
                    </td>
                  </tr>
                </table>
                <div style="margin-top: 24px; padding: 20px; background-color: #f9fafb; border: 2px solid #000000; border-radius: 4px;">
                  <div style="font-size: 16px; color: #333; line-height: 1.6;">
                    ${nextStepsContent}
                  </div>
                </div>
                ` : ''}
              </div>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 20px; background-color: #f9fafb; border-top: 2px solid #000000; text-align: center;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #666;">${translations.footer.companyName}</p>
              <p style="margin: 0 0 10px 0; font-size: 12px; color: #666;">${translations.footer.contactInfo}</p>
              ${getFooterContactCta()}
              <p style="margin: 0; font-size: 11px; color: #999;">${translations.footer.unsubscribe}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Generate HTML email template for "set your password" (admin-created customer)
 */
export function generateSetPasswordEmail(
  firstName: string,
  setPasswordLink: string,
  translations: SetPasswordEmailTranslations
): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${translations.subject}</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px solid #000000; border-radius: 8px; overflow: hidden;">
          <!-- Header -->
          <tr>
            <td style="padding: 20px; background-color: #ffffff; border-bottom: 2px solid #000000; text-align: center;">
              <img src="https://houseproshub.com/hph-logo-2.3.png" alt="House Pros Hub" height="56" style="display:block;margin:0 auto;max-height:56px;max-width:240px;" />
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${translations.greeting} ${firstName},</p>
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${translations.body}</p>
              <table cellpadding="0" cellspacing="0" style="margin: 24px 0 0 0;">
                <tr>
                  <td style="border-radius: 8px; background-color: #000000; padding: 0;">
                    <a href="${setPasswordLink}" style="display: inline-block; padding: 14px 28px; color: #ffffff; font-size: 16px; font-weight: bold; text-decoration: none;">${translations.cta}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px; background-color: #f9fafb; border-top: 2px solid #000000; text-align: center;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #666;">${translations.footer.companyName}</p>
              <p style="margin: 0 0 10px 0; font-size: 12px; color: #666;">${translations.footer.contactInfo}</p>
              ${getFooterContactCta()}
              <p style="margin: 0; font-size: 11px; color: #999;">${translations.footer.unsubscribe}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

export interface PasswordResetEmailData {
  resetLink: string;
  userName?: string;
  language: 'en' | 'es' | 'pt';
}

const passwordResetTranslations = {
  en: {
    title: 'Reset Your Password',
    subtitle: 'We received a request to reset your password for your House Pros Hub account.',
    greeting: (name?: string) => (name ? `Hello ${name},` : 'Hello,'),
    instruction: 'Click the button below to reset your password. This link will expire in 1 hour.',
    securityNote: 'Security Note:',
    securityText: 'If you did not request a password reset, please ignore this email. Your password will remain unchanged.',
    buttonText: 'Reset Password',
    alternativeText: "If the button doesn't work, copy and paste this link into your browser:",
    expiryNote: 'This link will expire in 1 hour.',
    thankYou: 'Thank you for using House Pros Hub!',
    questions: 'Questions? Contact us at',
  },
  es: {
    title: 'Restablece tu contraseña',
    subtitle: 'Recibimos una solicitud para restablecer la contraseña de tu cuenta de House Pros Hub.',
    greeting: (name?: string) => (name ? `Hola ${name},` : 'Hola,'),
    instruction: 'Haz clic en el botón de abajo para restablecer tu contraseña. Este enlace caducará en 1 hora.',
    securityNote: 'Nota de seguridad:',
    securityText: 'Si no solicitaste un restablecimiento de contraseña, ignora este correo. Tu contraseña no cambiará.',
    buttonText: 'Restablecer contraseña',
    alternativeText: "Si el botón no funciona, copia y pega este enlace en tu navegador:",
    expiryNote: 'Este enlace caducará en 1 hora.',
    thankYou: '¡Gracias por usar House Pros Hub!',
    questions: '¿Preguntas? Contáctanos en',
  },
  pt: {
    title: 'Redefinir sua senha',
    subtitle: 'Recebemos uma solicitação para redefinir a senha da sua conta House Pros Hub.',
    greeting: (name?: string) => (name ? `Olá ${name},` : 'Olá,'),
    instruction: 'Clique no botão abaixo para redefinir sua senha. Este link expira em 1 hora.',
    securityNote: 'Nota de segurança:',
    securityText: 'Se você não solicitou a redefinição de senha, ignore este e-mail. Sua senha permanecerá inalterada.',
    buttonText: 'Redefinir senha',
    alternativeText: 'Se o botão não funcionar, copie e cole este link no seu navegador:',
    expiryNote: 'Este link expira em 1 hora.',
    thankYou: 'Obrigado por usar o House Pros Hub!',
    questions: 'Dúvidas? Entre em contato em',
  },
} as const;

/**
 * Generate HTML email template for password reset (forgot password flow).
 */
export function generatePasswordResetEmail(data: PasswordResetEmailData): string {
  const t = passwordResetTranslations[data.language];
  const greeting = t.greeting(data.userName);
  return `
<!DOCTYPE html>
<html lang="${data.language}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t.title} - House Pros Hub</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px solid #000000; border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="padding: 20px; background-color: #ffffff; border-bottom: 2px solid #000000; text-align: center;">
              <img src="https://houseproshub.com/hph-logo-2.3.png" alt="House Pros Hub" height="56" style="display:block;margin:0 auto;max-height:56px;max-width:240px;" />
            </td>
          </tr>
          <tr>
            <td style="padding: 30px;">
              <p style="margin: 0 0 16px 0; font-size: 16px; color: #333;">${greeting}</p>
              <p style="margin: 0 0 16px 0; font-size: 16px; color: #333;">${t.subtitle}</p>
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${t.instruction}</p>
              <table cellpadding="0" cellspacing="0" style="margin: 24px 0 0 0;">
                <tr>
                  <td style="border-radius: 8px; background-color: #000000; padding: 0;">
                    <a href="${data.resetLink}" style="display: inline-block; padding: 14px 28px; color: #ffffff; font-size: 16px; font-weight: bold; text-decoration: none;">${t.buttonText}</a>
                  </td>
                </tr>
              </table>
              <p style="margin: 20px 0 8px 0; font-size: 14px; color: #666;">${t.alternativeText}</p>
              <p style="margin: 0 0 20px 0; font-size: 13px; color: #666; word-break: break-all;">${data.resetLink}</p>
              <p style="margin: 0 0 20px 0; font-size: 13px; color: #666; font-style: italic;">${t.expiryNote}</p>
              <div style="background-color: #f9fafb; border-left: 4px solid #000000; padding: 16px; margin: 20px 0 0 0;">
                <p style="margin: 0 0 8px 0; font-size: 14px; font-weight: bold; color: #333;">${t.securityNote}</p>
                <p style="margin: 0; font-size: 14px; color: #333;">${t.securityText}</p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px; background-color: #f9fafb; border-top: 2px solid #000000; text-align: center;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #666;">House Pros Hub</p>
              <p style="margin: 0 0 10px 0; font-size: 12px; color: #666;">${t.questions} <a href="mailto:${COMPANY_INFO.email.contact}" style="color: #000000;">${COMPANY_INFO.email.contact}</a></p>
              ${getFooterContactCta()}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

export interface PasswordChangedEmailData {
  userName?: string;
  language: 'en' | 'es' | 'pt';
  /** Support phone for "if you didn't change it" (e.g. (702) 232-0411). */
  supportPhoneDisplay: string;
}

const passwordChangedTranslations = {
  en: {
    subject: 'Your password was changed',
    greeting: (name?: string) => (name ? `Hi ${name},` : 'Hi,'),
    message: 'Your House Pros Hub account password was recently changed.',
    ifNotYou: 'If you did not change it, please contact us at',
    forAssistance: 'for assistance.',
    automatedDisclaimer: 'This email is sent from an automated system; please do not reply.',
    copyright: 'House Pros Hub. All rights reserved.',
  },
  es: {
    subject: 'Tu contraseña fue cambiada',
    greeting: (name?: string) => (name ? `Hola ${name},` : 'Hola,'),
    message: 'La contraseña de tu cuenta de House Pros Hub fue cambiada recientemente.',
    ifNotYou: 'Si no fuiste tú quien la cambió, contáctanos al',
    forAssistance: 'para recibir asistencia.',
    automatedDisclaimer: 'Este correo es enviado por un sistema automático; por favor no respondas.',
    copyright: 'House Pros Hub. Todos los derechos reservados.',
  },
  pt: {
    subject: 'Sua senha foi alterada',
    greeting: (name?: string) => (name ? `Olá ${name},` : 'Olá,'),
    message: 'A senha da sua conta House Pros Hub foi alterada recentemente.',
    ifNotYou: 'Se não foi você quem alterou, entre em contato conosco no',
    forAssistance: 'para assistência.',
    automatedDisclaimer: 'Este e-mail é enviado por um sistema automático; por favor não responda.',
    copyright: 'House Pros Hub. Todos os direitos reservados.',
  },
} as const;

/**
 * Generate HTML email template for password change confirmation (ADP-style).
 * Sent after user successfully changes password so they know the change occurred.
 */
export function generatePasswordChangedEmail(data: PasswordChangedEmailData): string {
  const t = passwordChangedTranslations[data.language];
  const greeting = t.greeting(data.userName);
  const supportPhone = data.supportPhoneDisplay;
  return `
<!DOCTYPE html>
<html lang="${data.language}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t.subject} - House Pros Hub</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px solid #000000; border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="padding: 20px; background-color: #ffffff; border-bottom: 2px solid #000000; text-align: center;">
              <img src="https://houseproshub.com/hph-logo-2.3.png" alt="House Pros Hub" height="56" style="display:block;margin:0 auto;max-height:56px;max-width:240px;" />
            </td>
          </tr>
          <tr>
            <td style="padding: 30px;">
              <p style="margin: 0 0 16px 0; font-size: 16px; color: #333;">${greeting}</p>
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #333;">${t.message}</p>
              <p style="margin: 0 0 24px 0; font-size: 16px; color: #333;">${t.ifNotYou} <a href="tel:+1${supportPhone.replace(/\D/g, '')}" style="color: #000000; font-weight: bold;">${supportPhone}</a> ${t.forAssistance}</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 24px; background-color: #f9fafb; border-top: 2px solid #e5e7eb; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 12px; color: #666;">${t.automatedDisclaimer}</p>
              <p style="margin: 0; font-size: 12px; color: #999;">© ${new Date().getFullYear()} ${t.copyright}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}
