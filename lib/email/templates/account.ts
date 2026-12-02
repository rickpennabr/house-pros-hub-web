/** Account emails: welcome, set password, password reset and changed, and the admin new-signup notice. Server only. */
import { brandedEmail, hubEmailBrand } from '@/lib/email/branded-layout';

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

  return brandedEmail({
    brand: hubEmailBrand(),
    heading: title,
    preheader: `${typeLabel}: ${data.name}`,
    details: [
      { label: 'Type', value: typeLabel },
      { label: 'Name', value: data.name, strong: true },
      { label: 'Email', value: data.email },
      ...(data.phone ? [{ label: 'Phone', value: data.phone }] : []),
    ],
    finePrint: 'House Pros Hub – Admin notification',
  });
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

  // The next-steps text comes from our own message files and is HTML (a short list).
  const nextSteps = nextStepsContent
    ? '<p style="margin:10px 0 10px 0;font-size:15px;font-weight:bold;color:#111827;">' + translations.nextSteps + '</p>' +
      '<div style="padding:16px 18px;border:1px solid #e5e7eb;border-radius:8px;font-size:14px;line-height:1.55;color:#374151;">' + nextStepsContent + '</div>'
    : '';

  return brandedEmail({
    brand: hubEmailBrand(),
    heading: translations.subject,
    preheader: welcomeMessage,
    paragraphs: [`${translations.greeting} ${userData.firstName},`, welcomeMessage],
    bodyHtml: nextSteps,
    button: translations.siteUrl ? { label: 'GO SEE THE PROS', url: `${translations.siteUrl}/businesslist` } : null,
    finePrint: [translations.footer.contactInfo, translations.footer.unsubscribe].filter(Boolean).join(' '),
  });
}

/**
 * Generate HTML email template for "set your password" (admin-created customer)
 */
export function generateSetPasswordEmail(
  firstName: string,
  setPasswordLink: string,
  translations: SetPasswordEmailTranslations
): string {
  return brandedEmail({
    brand: hubEmailBrand(),
    heading: translations.subject.replace(/\s*[–-]\s*House Pros Hub$/, ''),
    preheader: translations.body,
    paragraphs: [`${translations.greeting} ${firstName},`, translations.body],
    button: { label: translations.cta, url: setPasswordLink },
    finePrint: [translations.footer.contactInfo, translations.footer.unsubscribe].filter(Boolean).join(' '),
  });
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
  return brandedEmail({
    brand: hubEmailBrand(),
    heading: t.title,
    preheader: t.subtitle,
    paragraphs: [t.greeting(data.userName), t.subtitle, t.instruction, `${t.securityNote} ${t.securityText}`],
    button: { label: t.buttonText, url: data.resetLink },
    finePrint: `${t.expiryNote} ${t.thankYou}`,
  });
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
  return brandedEmail({
    brand: hubEmailBrand(),
    heading: t.subject,
    preheader: t.message,
    paragraphs: [t.greeting(data.userName), t.message, `${t.ifNotYou} ${data.supportPhoneDisplay} ${t.forAssistance}`],
    finePrint: `${t.automatedDisclaimer} © ${new Date().getFullYear()} ${t.copyright}`,
  });
}
