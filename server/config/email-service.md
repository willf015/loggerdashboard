# Email Alert Service Configuration

## Overview
The email alert system prevents spam by implementing these safeguards:

### 🛡️ Spam Prevention Mechanisms

1. **One Email Per Outage**: Only one email is sent when a unit first exceeds its threshold
2. **Alert State Tracking**: System tracks which units are currently alerting
3. **Automatic Reset**: Alert state resets when unit resumes reporting
4. **24-Hour Cooldown**: Minimum 24 hours between emails for the same unit
5. **Threshold Validation**: Configurable thresholds from 1 hour to 7 days

### 📧 Email Service Integration

To enable actual email sending, update the `sendEmailAlert` function in `server/routes/email-alerts.ts`:

#### Option 1: SendGrid
```typescript
import sgMail from '@sendgrid/mail';
sgMail.setApiKey(process.env.SENDGRID_API_KEY!);

const sendEmailAlert = async (alertConfig: UnitEmailAlert, lastMessageTime: string): Promise<boolean> => {
  try {
    const msg = {
      to: alertConfig.emailAddress,
      from: 'alerts@yourdomain.com',
      subject: `🚨 Unit Alert: ${alertConfig.unitId} Stopped Reporting`,
      html: emailContent.html
    };
    
    await sgMail.send(msg);
    return true;
  } catch (error) {
    console.error('SendGrid error:', error);
    return false;
  }
};
```

#### Option 2: AWS SES
```typescript
import AWS from 'aws-sdk';
const ses = new AWS.SES({ region: 'us-east-1' });

const sendEmailAlert = async (alertConfig: UnitEmailAlert, lastMessageTime: string): Promise<boolean> => {
  try {
    const params = {
      Source: 'alerts@yourdomain.com',
      Destination: { ToAddresses: [alertConfig.emailAddress] },
      Message: {
        Subject: { Data: `🚨 Unit Alert: ${alertConfig.unitId} Stopped Reporting` },
        Body: { Html: { Data: emailContent.html } }
      }
    };
    
    await ses.sendEmail(params).promise();
    return true;
  } catch (error) {
    console.error('AWS SES error:', error);
    return false;
  }
};
```

#### Option 3: Nodemailer (SMTP)
```typescript
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransporter({
  host: process.env.SMTP_HOST,
  port: 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

const sendEmailAlert = async (alertConfig: UnitEmailAlert, lastMessageTime: string): Promise<boolean> => {
  try {
    await transporter.sendMail({
      from: 'alerts@yourdomain.com',
      to: alertConfig.emailAddress,
      subject: `🚨 Unit Alert: ${alertConfig.unitId} Stopped Reporting`,
      html: emailContent.html
    });
    return true;
  } catch (error) {
    console.error('SMTP error:', error);
    return false;
  }
};
```

### 🔄 Automatic Monitoring

Set up a cron job or scheduled task to periodically check for alerts:

```bash
# Check every 15 minutes
*/15 * * * * curl -X GET http://localhost:8080/api/email-alerts/check
```

Or use a more robust scheduler like node-cron:

```typescript
import cron from 'node-cron';

// Check every 15 minutes
cron.schedule('*/15 * * * *', async () => {
  try {
    console.log('Running email alert check...');
    await fetch('http://localhost:8080/api/email-alerts/check');
  } catch (error) {
    console.error('Scheduled email check failed:', error);
  }
});
```

### 🏗️ Production Database Integration

Replace localStorage with proper database storage:

```typescript
// Replace getEmailAlertConfigs() with:
const getEmailAlertConfigs = async (): Promise<UnitEmailAlert[]> => {
  const result = await db.query('SELECT * FROM unit_email_alerts WHERE enabled = true');
  return result.rows;
};

// Replace markEmailAlertSent() with:
const markEmailAlertSent = async (unitId: string, lastMessageTime: string): Promise<void> => {
  await db.query(`
    UPDATE unit_email_alerts 
    SET last_email_sent = NOW(), 
        is_currently_alerting = true,
        last_message_timestamp = $2
    WHERE unit_id = $1
  `, [unitId, lastMessageTime]);
};
```

### 🧪 Testing

- Use the "Test Email" button in unit settings to verify email delivery
- Monitor `/api/email-alerts/check` endpoint for monitoring status
- Check server logs for detailed email alert processing information

### 📊 Environment Variables

Add to your `.env` file:
```
# Email Service (choose one)
SENDGRID_API_KEY=your_sendgrid_key
AWS_ACCESS_KEY_ID=your_aws_key
AWS_SECRET_ACCESS_KEY=your_aws_secret
SMTP_HOST=smtp.yourdomain.com
SMTP_USER=alerts@yourdomain.com
SMTP_PASS=your_smtp_password

# Alert Settings
FROM_EMAIL=alerts@yourdomain.com
ALERT_COOLDOWN_HOURS=24
```
