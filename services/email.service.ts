import { getAuthConfig, type AuthConfig, type EmailConfig } from "../config"

// ============================================================================
// EMAIL TEMPLATES
// ============================================================================

const DEFAULT_TEMPLATES = {
  verifyEmail: {
    subject: "Verify your email address",
    html: (code: string, name?: string | null) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 24px;">Verify Your Email</h1>
  </div>
  <div style="background: #ffffff; padding: 30px; border: 1px solid #e0e0e0; border-top: none; border-radius: 0 0 10px 10px;">
    <p>Hi${name ? ` ${name}` : ''},</p>
    <p>Thanks for signing up! Please use the following code to verify your email address:</p>
    <div style="background: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
      <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #333;">${code}</span>
    </div>
    <p style="color: #666; font-size: 14px;">This code will expire in 10 minutes.</p>
    <p style="color: #666; font-size: 14px;">If you didn't create an account, you can safely ignore this email.</p>
  </div>
</body>
</html>
    `,
  },
  resetPassword: {
    subject: "Reset your password",
    html: (code: string, name?: string | null) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); padding: 30px; border-radius: 10px 10px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 24px;">Reset Your Password</h1>
  </div>
  <div style="background: #ffffff; padding: 30px; border: 1px solid #e0e0e0; border-top: none; border-radius: 0 0 10px 10px;">
    <p>Hi${name ? ` ${name}` : ''},</p>
    <p>We received a request to reset your password. Use the following code to proceed:</p>
    <div style="background: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
      <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #333;">${code}</span>
    </div>
    <p style="color: #666; font-size: 14px;">This code will expire in 10 minutes.</p>
    <p style="color: #666; font-size: 14px;">If you didn't request a password reset, you can safely ignore this email.</p>
  </div>
</body>
</html>
    `,
  },
  loginOtp: {
    subject: "Your login code",
    html: (code: string, name?: string | null) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%); padding: 30px; border-radius: 10px 10px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 24px;">Login Code</h1>
  </div>
  <div style="background: #ffffff; padding: 30px; border: 1px solid #e0e0e0; border-top: none; border-radius: 0 0 10px 10px;">
    <p>Hi${name ? ` ${name}` : ''},</p>
    <p>Use the following code to complete your login:</p>
    <div style="background: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
      <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #333;">${code}</span>
    </div>
    <p style="color: #666; font-size: 14px;">This code will expire in 10 minutes.</p>
    <p style="color: #666; font-size: 14px;">If you didn't try to log in, please secure your account immediately.</p>
  </div>
</body>
</html>
    `,
  },
  workspaceInvitation: {
    subject: (workspaceName: string) => `You've been invited to join ${workspaceName}`,
    html: (inviteUrl: string, workspaceName: string, inviterName: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 24px;">Workspace Invitation</h1>
  </div>
  <div style="background: #ffffff; padding: 30px; border: 1px solid #e0e0e0; border-top: none; border-radius: 0 0 10px 10px;">
    <p>Hi,</p>
    <p><strong>${inviterName}</strong> has invited you to join <strong>${workspaceName}</strong>.</p>
    <div style="text-align: center; margin: 30px 0;">
      <a href="${inviteUrl}" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Accept Invitation</a>
    </div>
    <p style="color: #666; font-size: 14px;">This invitation will expire in 7 days.</p>
    <p style="color: #666; font-size: 14px;">If you weren't expecting this invitation, you can safely ignore this email.</p>
  </div>
</body>
</html>
    `,
  },
}

// ============================================================================
// EMAIL SERVICE
// ============================================================================

export class EmailService {
  private config: EmailConfig

  constructor(config: EmailConfig) {
    this.config = config
  }

  // -------------------------------------------------------------------------
  // SEND EMAIL
  // -------------------------------------------------------------------------

  /**
   * Send an email
   */
  async sendEmail(options: {
    to: string
    subject: string
    html: string
    text?: string
  }): Promise<void> {
    switch (this.config.provider) {
      case "smtp":
        await this.sendViaSMTP(options)
        break
      case "sendgrid":
        await this.sendViaSendGrid(options)
        break
      case "ses":
        await this.sendViaSES(options)
        break
      default:
        throw new Error(`Unsupported email provider: ${this.config.provider}`)
    }
  }

  /**
   * Send via SMTP (nodemailer)
   */
  private async sendViaSMTP(options: {
    to: string
    subject: string
    html: string
    text?: string
  }): Promise<void> {
    if (!this.config.smtp) {
      throw new Error("SMTP configuration is missing")
    }

    // Dynamic import to avoid bundling nodemailer if not used
    const nodemailer = await import("nodemailer")

    const transporter = nodemailer.createTransport({
      host: this.config.smtp.host,
      port: this.config.smtp.port,
      secure: this.config.smtp.secure,
      auth: {
        user: this.config.smtp.user,
        pass: this.config.smtp.password,
      },
    })

    const from = this.config.fromName
      ? `"${this.config.fromName}" <${this.config.from}>`
      : this.config.from

    await transporter.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    })
  }

  /**
   * Send via SendGrid
   */
  private async sendViaSendGrid(options: {
    to: string
    subject: string
    html: string
    text?: string
  }): Promise<void> {
    if (!this.config.sendgridApiKey) {
      throw new Error("SendGrid API key is missing")
    }

    const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.sendgridApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: options.to }] }],
        from: {
          email: this.config.from,
          name: this.config.fromName,
        },
        subject: options.subject,
        content: [
          { type: "text/html", value: options.html },
          ...(options.text ? [{ type: "text/plain", value: options.text }] : []),
        ],
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`SendGrid error: ${error}`)
    }
  }

  /**
   * Send via AWS SES
   * Note: Requires @aws-sdk/client-ses to be installed
   */
  private async sendViaSES(options: {
    to: string
    subject: string
    html: string
    text?: string
  }): Promise<void> {
    if (!this.config.sesAccessKeyId || !this.config.sesSecretAccessKey || !this.config.sesRegion) {
      throw new Error("AWS SES configuration is incomplete")
    }

    // Dynamic import to avoid requiring the AWS SDK at build time
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let awsSes: any

    try {
      // Use dynamic import with string to avoid TypeScript checking for the module
      const moduleName = "@aws-sdk/client-ses"
      awsSes = await import(/* webpackIgnore: true */ moduleName)
    } catch {
      throw new Error("AWS SES requires @aws-sdk/client-ses to be installed. Run: npm install @aws-sdk/client-ses")
    }

    if (!awsSes || !awsSes.SESClient || !awsSes.SendEmailCommand) {
      throw new Error("AWS SES requires @aws-sdk/client-ses to be installed. Run: npm install @aws-sdk/client-ses")
    }

    const { SESClient, SendEmailCommand } = awsSes

    const client = new SESClient({
      region: this.config.sesRegion,
      credentials: {
        accessKeyId: this.config.sesAccessKeyId,
        secretAccessKey: this.config.sesSecretAccessKey,
      },
    })

    const command = new SendEmailCommand({
      Source: this.config.fromName
        ? `${this.config.fromName} <${this.config.from}>`
        : this.config.from,
      Destination: {
        ToAddresses: [options.to],
      },
      Message: {
        Subject: { Data: options.subject },
        Body: {
          Html: { Data: options.html },
          ...(options.text ? { Text: { Data: options.text } } : {}),
        },
      },
    })

    await client.send(command)
  }

  // -------------------------------------------------------------------------
  // AUTH EMAILS
  // -------------------------------------------------------------------------

  /**
   * Send email verification OTP
   */
  async sendVerificationEmail(
    to: string,
    code: string,
    name?: string | null
  ): Promise<void> {
    const template = this.config.templates?.verifyEmail
    const subject = template?.subject || DEFAULT_TEMPLATES.verifyEmail.subject
    const html = template?.bodyTemplate
      ? template.bodyTemplate.replace("{{code}}", code).replace("{{name}}", name || "")
      : DEFAULT_TEMPLATES.verifyEmail.html(code, name)

    await this.sendEmail({ to, subject, html })
  }

  /**
   * Send password reset OTP
   */
  async sendPasswordResetEmail(
    to: string,
    code: string,
    name?: string | null
  ): Promise<void> {
    const template = this.config.templates?.resetPassword
    const subject = template?.subject || DEFAULT_TEMPLATES.resetPassword.subject
    const html = template?.bodyTemplate
      ? template.bodyTemplate.replace("{{code}}", code).replace("{{name}}", name || "")
      : DEFAULT_TEMPLATES.resetPassword.html(code, name)

    await this.sendEmail({ to, subject, html })
  }

  /**
   * Send login OTP
   */
  async sendLoginOTPEmail(
    to: string,
    code: string,
    name?: string | null
  ): Promise<void> {
    const template = this.config.templates?.loginOtp
    const subject = template?.subject || DEFAULT_TEMPLATES.loginOtp.subject
    const html = template?.bodyTemplate
      ? template.bodyTemplate.replace("{{code}}", code).replace("{{name}}", name || "")
      : DEFAULT_TEMPLATES.loginOtp.html(code, name)

    await this.sendEmail({ to, subject, html })
  }

  /**
   * Send workspace invitation email
   */
  async sendWorkspaceInvitationEmail(
    to: string,
    inviteUrl: string,
    workspaceName: string,
    inviterName: string
  ): Promise<void> {
    const subject = DEFAULT_TEMPLATES.workspaceInvitation.subject(workspaceName)
    const html = DEFAULT_TEMPLATES.workspaceInvitation.html(
      inviteUrl,
      workspaceName,
      inviterName
    )

    await this.sendEmail({ to, subject, html })
  }
}

// ============================================================================
// FACTORY
// ============================================================================

let emailServiceInstance: EmailService | null = null

/**
 * Create an EmailService instance
 */
export function createEmailService(config?: AuthConfig): EmailService {
  const resolvedConfig = config || getAuthConfig()
  return new EmailService(resolvedConfig.email)
}

/**
 * Get the EmailService singleton instance
 */
export function getEmailService(): EmailService {
  if (!emailServiceInstance) {
    emailServiceInstance = createEmailService()
  }
  return emailServiceInstance
}

/**
 * Reset the EmailService instance (for testing)
 */
export function resetEmailService(): void {
  emailServiceInstance = null
}
