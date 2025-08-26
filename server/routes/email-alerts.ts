import { RequestHandler } from "express";

// Email alert configuration interface (matches frontend)
interface UnitEmailAlert {
  unitId: string;
  enabled: boolean;
  emailAddress: string;
  thresholdHours: number;
  description?: string;
  lastUpdated: string;
  lastEmailSent?: string;
  isCurrentlyAlerting?: boolean;
  lastMessageTimestamp?: string;
}

// Get all email alert configurations from localStorage (would be database in production)
const getEmailAlertConfigs = (): UnitEmailAlert[] => {
  try {
    // In a real implementation, this would come from a database
    // For now, we simulate getting it from localStorage-like storage
    return [];
  } catch (error) {
    console.error('Failed to load email alert configs:', error);
    return [];
  }
};

// Check if an email should be sent for a unit (spam prevention logic)
const shouldSendEmailAlert = (alertConfig: UnitEmailAlert, lastMessageTime: string): boolean => {
  if (!alertConfig.enabled) {
    return false;
  }

  const now = Date.now();
  const lastMessage = new Date(lastMessageTime).getTime();
  const thresholdMs = alertConfig.thresholdHours * 60 * 60 * 1000;
  const cooldownMs = 24 * 60 * 60 * 1000; // 24 hour cooldown

  // Check if unit has exceeded the threshold
  const isOverThreshold = (now - lastMessage) > thresholdMs;
  if (!isOverThreshold) {
    return false;
  }

  // Check if we're already alerting for this outage
  if (alertConfig.isCurrentlyAlerting) {
    return false; // Already sent alert for this outage
  }

  // Check cooldown period since last email
  if (alertConfig.lastEmailSent) {
    const lastEmailTime = new Date(alertConfig.lastEmailSent).getTime();
    const timeSinceLastEmail = now - lastEmailTime;
    if (timeSinceLastEmail < cooldownMs) {
      return false; // Still in cooldown period
    }
  }

  return true; // OK to send alert
};

// Send email alert (placeholder - implement with your email service)
const sendEmailAlert = async (alertConfig: UnitEmailAlert, lastMessageTime: string): Promise<boolean> => {
  try {
    const timeSinceLastMessage = Math.floor((Date.now() - new Date(lastMessageTime).getTime()) / (1000 * 60 * 60));
    
    const emailContent = {
      to: alertConfig.emailAddress,
      subject: `🚨 Unit Alert: ${alertConfig.unitId} Stopped Reporting`,
      html: `
        <h2>Unit Communication Alert</h2>
        <p><strong>Unit ID:</strong> ${alertConfig.unitId}</p>
        <p><strong>Status:</strong> No messages received for ${timeSinceLastMessage} hours</p>
        <p><strong>Threshold:</strong> ${alertConfig.thresholdHours} hours</p>
        <p><strong>Last Message:</strong> ${new Date(lastMessageTime).toLocaleString()}</p>
        <hr>
        <p><small>This is an automated alert. You will not receive another email for this unit until it resumes reporting and then stops again.</small></p>
      `
    };

    // TODO: Implement actual email sending with your preferred service
    // Examples: SendGrid, AWS SES, Nodemailer, etc.
    console.log(`📧 [EMAIL ALERT] Would send email to ${emailContent.to}:`, emailContent.subject);
    
    // Simulate email sending
    await new Promise(resolve => setTimeout(resolve, 100));
    
    return true; // Email sent successfully
  } catch (error) {
    console.error(`Failed to send email alert for unit ${alertConfig.unitId}:`, error);
    return false;
  }
};

// Update email alert state after sending
const markEmailAlertSent = (unitId: string, lastMessageTime: string): void => {
  // TODO: Update database with new alert state
  console.log(`📧 [ALERT STATE] Marked email sent for unit ${unitId}, entering alerting state`);
};

// Reset alert state when unit resumes reporting
const resetEmailAlertState = (unitId: string, newMessageTime: string): void => {
  // TODO: Update database to reset alerting state
  console.log(`✅ [ALERT STATE] Reset alerting state for unit ${unitId} - unit resumed reporting`);
};

// Main email alert monitoring function
export const checkEmailAlerts: RequestHandler = async (req, res) => {
  try {
    const startTime = Date.now();
    console.log(`🔍 [EMAIL MONITOR] Starting email alert check at ${new Date().toISOString()}`);

    // Get current logs to determine last message times
    const logsResponse = await fetch("http://127.0.0.1:3000/logs");
    if (!logsResponse.ok) {
      throw new Error(`Failed to fetch logs: ${logsResponse.status}`);
    }
    
    const logs = await logsResponse.json();
    console.log(`📊 [EMAIL MONITOR] Processing ${logs.length} log entries`);

    // Group logs by unit to find last message time for each unit
    const unitLastMessage = new Map<string, string>();
    logs.forEach((log: any) => {
      if (log.origin?.id) {
        const unitId = log.origin.id;
        const messageTime = log.server_received_at || log.time;
        
        if (!unitLastMessage.has(unitId) || 
            new Date(messageTime) > new Date(unitLastMessage.get(unitId)!)) {
          unitLastMessage.set(unitId, messageTime);
        }
      }
    });

    // Get all email alert configurations
    const emailConfigs = getEmailAlertConfigs();
    console.log(`⚙️ [EMAIL MONITOR] Checking ${emailConfigs.length} email alert configurations`);

    let alertsSent = 0;
    let alertsReset = 0;

    // Check each configured unit
    for (const config of emailConfigs) {
      if (!config.enabled) continue;

      const lastMessage = unitLastMessage.get(config.unitId);
      if (!lastMessage) {
        console.log(`⚠️ [EMAIL MONITOR] No messages found for unit ${config.unitId}`);
        continue;
      }

      // Check if unit resumed reporting (reset alert state)
      if (config.isCurrentlyAlerting && config.lastMessageTimestamp) {
        const lastKnownMessage = new Date(config.lastMessageTimestamp).getTime();
        const currentMessage = new Date(lastMessage).getTime();
        
        if (currentMessage > lastKnownMessage) {
          resetEmailAlertState(config.unitId, lastMessage);
          alertsReset++;
          continue; // Don't check for new alerts if we just reset
        }
      }

      // Check if we should send an alert
      if (shouldSendEmailAlert(config, lastMessage)) {
        console.log(`🚨 [EMAIL MONITOR] Unit ${config.unitId} needs alert - no messages for ${Math.floor((Date.now() - new Date(lastMessage).getTime()) / (1000 * 60 * 60))} hours`);
        
        const emailSent = await sendEmailAlert(config, lastMessage);
        if (emailSent) {
          markEmailAlertSent(config.unitId, lastMessage);
          alertsSent++;
        }
      }
    }

    const duration = Date.now() - startTime;
    console.log(`✅ [EMAIL MONITOR] Check completed in ${duration}ms - ${alertsSent} alerts sent, ${alertsReset} alerts reset`);

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      stats: {
        totalConfigs: emailConfigs.length,
        alertsSent,
        alertsReset,
        unitsChecked: unitLastMessage.size,
        processingTimeMs: duration
      }
    });

  } catch (error) {
    console.error('Email alert check failed:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString()
    });
  }
};

// Manual trigger for testing email alerts
export const testEmailAlert: RequestHandler = async (req, res) => {
  try {
    const { unitId, emailAddress } = req.body;

    if (!unitId || !emailAddress) {
      return res.status(400).json({
        success: false,
        error: 'unitId and emailAddress are required'
      });
    }

    const testConfig: UnitEmailAlert = {
      unitId,
      enabled: true,
      emailAddress,
      thresholdHours: 1,
      lastUpdated: new Date().toISOString()
    };

    const emailSent = await sendEmailAlert(testConfig, new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()); // 2 hours ago
    
    res.json({
      success: emailSent,
      message: emailSent ? 'Test email sent successfully' : 'Failed to send test email',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Test email failed:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
