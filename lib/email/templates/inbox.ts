/** The admin notice for a message that came into the Hub inbox. Server only. */


export interface IncomingEmailNotificationData {
  fromEmail: string;
  fromName?: string;
  toEmail: string;
  subject?: string;
  textContent?: string;
  htmlContent?: string;
  receivedAt: string;
  hasAttachments: boolean;
  attachmentCount: number;
  emailId?: string;
}

/**
 * Generate HTML email template for incoming email notification to admin
 */
export function generateIncomingEmailNotification(
  emailData: IncomingEmailNotificationData
): string {
  const fromDisplay = emailData.fromName
    ? `${emailData.fromName} <${emailData.fromEmail}>`
    : emailData.fromEmail;

  const subject = emailData.subject || '(No Subject)';
  const content = emailData.htmlContent || emailData.textContent || 'No content available';
  const isHtml = !!emailData.htmlContent;

  const receivedDate = new Date(emailData.receivedAt).toLocaleString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Email Received: ${subject}</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px;">
    <tr>
      <td align="center">
        <table width="700" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 2px solid #000000; border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="padding: 20px; background-color: #ffffff; border-bottom: 2px solid #000000; text-align: center;">
              <img src="https://houseproshub.com/hph-logo-2.3.png" alt="House Pros Hub" height="48" style="display:block;margin:0 auto 12px auto;max-height:48px;max-width:200px;" /><h1 style="margin: 0; font-size: 24px; font-weight: bold; color: #000000;">New Email Received</h1>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 30px; background-color: #f9fafb; border-bottom: 2px solid #e5e7eb;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding: 8px 0; font-size: 14px; color: #374151;">
                    <strong>From:</strong> ${fromDisplay}
                  </td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-size: 14px; color: #374151;">
                    <strong>To:</strong> ${emailData.toEmail}
                  </td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-size: 14px; color: #374151;">
                    <strong>Subject:</strong> ${subject}
                  </td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-size: 14px; color: #374151;">
                    <strong>Received:</strong> ${receivedDate}
                  </td>
                </tr>
                ${emailData.hasAttachments ? `
                <tr>
                  <td style="padding: 8px 0; font-size: 14px; color: #374151;">
                    <strong>Attachments:</strong> ${emailData.attachmentCount} file(s)
                  </td>
                </tr>
                ` : ''}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 30px;">
              <div style="font-size: 16px; color: #333; line-height: 1.6;">
                ${isHtml ? content : `<pre style="white-space: pre-wrap; font-family: Arial, sans-serif; margin: 0;">${content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>`}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px; background-color: #f9fafb; border-top: 2px solid #e5e7eb; text-align: center;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #666;">House Pros Hub</p>
              <p style="margin: 0; font-size: 12px; color: #999;">
                This is an automated notification of an incoming email to ${emailData.toEmail}
                ${emailData.emailId ? `<br>Email ID: ${emailData.emailId}` : ''}
              </p>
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
