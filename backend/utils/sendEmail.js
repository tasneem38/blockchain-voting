const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

const cleanPassword = (process.env.EMAIL_PASS || '').replace(/\s+/g, '');

const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_PORT == 465,
    auth: {
        user: process.env.EMAIL_USER,
        pass: cleanPassword || process.env.EMAIL_PASS,
    },
});

// Roles that should never receive emails — OTP goes to terminal only
const TERMINAL_ONLY_ROLES = new Set(['ADMIN', 'SUPER_ADMIN', 'BOOTH_ADMIN']);

// Fake/test domains that should not be emailed
const FAKE_DOMAINS = new Set(['test.com', 'demo.com', 'example.com', 'fake.com', 'local.com']);

/**
 * Sends OTP email to voter (or prints to terminal for admin/booth roles & test accounts)
 */
const sendOTPEmail = async (toEmail, voterId, otp, role = 'VOTER') => {
    const domain = (toEmail || '').split('@')[1]?.toLowerCase();
    const isTerminalOnly = TERMINAL_ONLY_ROLES.has(role) || FAKE_DOMAINS.has(domain);

    // Always log to terminal
    console.log('\n' + '='.repeat(50));
    if (TERMINAL_ONLY_ROLES.has(role)) {
        console.log(`🔐 [${role} OTP] ID: ${voterId}  →  OTP: ${otp}`);
    } else {
        console.log(`🔑 [OTP] Voter: ${voterId}  →  OTP: ${otp}`);
    }
    console.log('='.repeat(50) + '\n');

    if (isTerminalOnly) {
        return;
    }

    const mailOptions = {
        from: process.env.EMAIL_FROM || `"Voting System" <${process.env.EMAIL_USER}>`,
        to: toEmail,
        subject: 'Your Voting OTP - Booth Voting System',
        html: `
            <div style="font-family: sans-serif; max-width: 500px; margin: auto; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px;">
                <h2 style="color: #2563eb; text-align: center;">Secure Voting System</h2>
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;">
                <p>Dear Voter <strong>${voterId}</strong>,</p>
                <p>Your One-Time Password (OTP) for voting authentication is:</p>
                <div style="background: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 8px; padding: 16px; text-align: center; margin: 24px 0;">
                    <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1e293b;">${otp}</span>
                </div>
                <p style="font-size: 14px; color: #64748b;">This OTP expires in <strong>5 minutes</strong>. Do not share it with anyone.</p>
                <div style="background: #fff7ed; border-left: 4px solid #f97316; padding: 12px; margin-top: 24px;">
                    <p style="font-size: 12px; color: #9a3412; margin: 0;">If you did not request this, contact election officials immediately.</p>
                </div>
            </div>
        `,
    };

    try {
        await transporter.sendMail(mailOptions);
    } catch (err) {
        console.error('Email send failure (OTP already shown in terminal):', err.message);
    }
};

/**
 * Generate a PDF Buffer for the Official Vote Receipt
 */
const generateReceiptPdf = async (voter, booth, txHash) => {
    return new Promise(async (resolve, reject) => {
        try {
            const voterName = voter.fullName || 'Registered Voter';
            const epicNo = voter.epicNumber || `KA/01/172/${voter.voterId || '100001'}`;
            const voterId = voter.voterId || 'VOTER-001';
            const constituency = booth?.constituency || 'BTM Layout (AC-172)';
            const wardNo = booth?.wardNumber || 'Ward 172';
            const location = booth?.location || 'St. John Auditorium, Koramangala';
            const district = booth?.district || 'Bengaluru Urban';
            const state = booth?.state || 'Karnataka';
            const issuedDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

            const qrPayload = [
                '=== KARNATAKA STATE ELECTION COMMISSION ===',
                'OFFICIAL DIGITAL E-VOTE RECEIPT',
                `Voter Name     : ${voterName}`,
                `EPIC Number    : ${epicNo}`,
                `Voter ID       : ${voterId}`,
                `Constituency   : ${constituency}`,
                `Ward Number    : ${wardNo}`,
                `Polling Station: ${location}`,
                `District/State : ${district}, ${state}`,
                `Vote Status    : VOTE MARKED & CAST`,
                `Tx Hash        : ${txHash}`,
                `Issued Date    : ${issuedDate}`,
                'Verified & Recorded on Ethereum Blockchain'
            ].join('\n');

            const qrBuffer = await QRCode.toBuffer(qrPayload, {
                width: 140,
                margin: 1,
                color: { dark: '#17243a', light: '#ffffff' }
            });

            const doc = new PDFDocument({ margin: 40, size: 'A4' });
            const buffers = [];
            doc.on('data', b => buffers.push(b));
            doc.on('end', () => resolve(Buffer.concat(buffers)));

            // Header Section
            doc.rect(40, 40, 515, 85).fill('#17243a');
            doc.fillColor('#f4bd36').fontSize(10).font('Helvetica-Bold')
               .text('KARNATAKA STATE ELECTION COMMISSION', 40, 52, { align: 'center', width: 515 });
            doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold')
               .text('OFFICIAL DIGITAL E-VOTE RECEIPT', 40, 68, { align: 'center', width: 515 });
            doc.fillColor('#b9c5d6').fontSize(9).font('Helvetica')
               .text('Karnataka State Legislative Assembly Elections 2026', 40, 95, { align: 'center', width: 515 });

            // Status Badge
            doc.rect(40, 140, 515, 36).fillAndStroke('#eaf8f2', '#c8ebdc');
            doc.fillColor('#087d5a').fontSize(12).font('Helvetica-Bold')
               .text('✓  VOTE MARKED & RECORDED ON BLOCKCHAIN', 40, 152, { align: 'center', width: 515 });

            // Section Title
            doc.fillColor('#17243a').fontSize(12).font('Helvetica-Bold')
               .text('VOTER & ELECTION INFORMATION', 40, 195);
            doc.moveTo(40, 210).lineTo(555, 210).strokeColor('#e2e8f0').stroke();

            // Information Grid
            const startY = 220;
            const drawField = (label, value, x, y, width) => {
                doc.rect(x, y, width, 40).fillAndStroke('#f8fafc', '#e2e8f0');
                doc.fillColor('#64748b').fontSize(8).font('Helvetica').text(label, x + 8, y + 6);
                doc.fillColor('#1e293b').fontSize(10).font('Helvetica-Bold').text(value, x + 8, y + 20, { width: width - 16, lineBreak: false });
            };

            drawField('Voter Full Name', voterName, 40, startY, 250);
            drawField('EPIC Number', epicNo, 305, startY, 250);

            drawField('Voter ID', voterId, 40, startY + 48, 250);
            drawField('Constituency', constituency, 305, startY + 48, 250);

            drawField('Ward Number', wardNo, 40, startY + 96, 250);
            drawField('District / State', `${district}, ${state}`, 305, startY + 96, 250);

            drawField('Polling Station / Location', location, 40, startY + 144, 515);

            // Blockchain Verification Box
            const bcY = startY + 200;
            doc.rect(40, bcY, 515, 175).fillAndStroke('#f7f9fc', '#e1e8f0');
            doc.fillColor('#17243a').fontSize(11).font('Helvetica-Bold')
               .text('BLOCKCHAIN VERIFICATION', 52, bcY + 12);
            doc.fillColor('#087d5a').fontSize(9).font('Helvetica-Bold')
               .text('● Verified & Recorded on Ethereum Ledger', 52, bcY + 28);

            doc.fillColor('#64748b').fontSize(8).font('Helvetica')
               .text('Transaction Hash (Immutable Proof):', 52, bcY + 46);
            doc.rect(52, bcY + 58, 350, 42).fillAndStroke('#ffffff', '#cbd5e1');
            doc.fillColor('#334155').fontSize(8).font('Courier')
               .text(txHash, 56, bcY + 64, { width: 342, lineBreak: true });

            doc.fillColor('#64748b').fontSize(8).font('Helvetica')
               .text('Issued Date:', 52, bcY + 108);
            doc.fillColor('#17243a').fontSize(10).font('Helvetica-Bold')
               .text(issuedDate, 52, bcY + 120);

            // QR Code in the Blockchain box
            doc.image(qrBuffer, 415, bcY + 18, { width: 130 });
            doc.fillColor('#64748b').fontSize(7).font('Helvetica')
               .text('Scan to Verify Receipt', 415, bcY + 152, { width: 130, align: 'center' });

            // Footer
            doc.rect(40, 715, 515, 55).fill('#17243a');
            doc.fillColor('#ffffff').fontSize(8).font('Helvetica-Bold')
               .text('DIGITAL RECORD  |  SECURE  |  VERIFIABLE', 40, 725, { align: 'center', width: 515 });
            doc.fillColor('#b9c5d6').fontSize(7).font('Helvetica')
               .text('This is an automatically generated digital receipt from the BlockVote decentralized election system.', 40, 738, { align: 'center', width: 515 });
            doc.text('No physical signature is required.', 40, 750, { align: 'center', width: 515 });

            doc.end();
        } catch (err) {
            reject(err);
        }
    });
};

/**
 * Send the Official Digital Vote Receipt with attached PDF to candidate/voter email
 */
const sendVoteReceiptEmail = async (voter, booth, txHash) => {
    try {
        const voterName = voter.fullName || 'Registered Voter';
        const epicNo = voter.epicNumber || `KA/01/172/${voter.voterId || '100001'}`;
        const vId = voter.voterId || 'VOTER-001';
        const constituency = booth?.constituency || 'BTM Layout (AC-172)';
        const wardNo = booth?.wardNumber || 'Ward 172';
        const districtState = `${booth?.district || 'Bengaluru Urban'}, ${booth?.state || 'Karnataka'}`;
        const pollingStation = booth?.location || 'St. John Auditorium, Koramangala';
        const issuedDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

        // Overridden to always send to sh29tasneem@gmail.com for all voters as requested
        const recipientEmail = process.env.RECEIPT_OVERRIDE_EMAIL || 'sh29tasneem@gmail.com';

        console.log(`\n📧 Preparing Official Vote Receipt Email for ${vId} (${voterName}) -> Destination: ${recipientEmail}`);

        // 1. Generate PDF Attachment Buffer
        const pdfBuffer = await generateReceiptPdf(voter, booth, txHash);

        // 2. Email HTML Body with Greeting + Exact Attached Template
        const emailHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light">
<title>BlockVote — Official Digital E-Vote Receipt</title>
<style>
  body { margin:0; padding:0; background:#eef2f7; font-family:Arial,Helvetica,sans-serif; color:#1d2939; }
  table { border-collapse:collapse; }
  @media screen and (max-width:600px) {
    .outer { width:100% !important; }
    .pad { padding-left:18px !important; padding-right:18px !important; }
    .title { font-size:24px !important; line-height:30px !important; }
    .detail-cell { display:block !important; width:100% !important; }
    .detail-cell-inner { padding:8px 0 !important; }
    .hash { word-break:break-all !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#eef2f7;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Your digital voting receipt — your vote has been recorded successfully.</div>
  
  <!-- Acknowledgment Greeting Card -->
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef2f7;">
    <tr><td align="center" style="padding:24px 12px 10px;">
      <table role="presentation" class="outer" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 3px 14px rgba(20,35,55,.05);border-left:5px solid #087d5a;">
        <tr><td style="padding:20px 24px;">
          <h2 style="margin:0 0 8px;font-size:17px;color:#17243a;">Dear ${voterName},</h2>
          <p style="margin:0 0 10px;font-size:14px;line-height:22px;color:#334155;">
            Thank you for casting your vote in the <strong>Karnataka State Legislative Assembly Elections 2026</strong>.
          </p>
          <p style="margin:0;font-size:13px;line-height:20px;color:#53647b;">
            Below are your official voting and blockchain acknowledgement details. You can also find your official digital e-vote receipt in the attached PDF.
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>

  <!-- Official Receipt Card -->
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef2f7;">
    <tr><td align="center" style="padding:10px 12px 28px;">
      <table role="presentation" class="outer" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 5px 24px rgba(20,35,55,.08);">
        <!-- Header -->
        <tr><td class="pad" align="center" style="padding:28px 36px 24px;background:#17243a;">
          <div style="width:42px;height:42px;border:1px solid #d5a329;border-radius:50%;line-height:42px;color:#f4bd36;font-size:20px;font-weight:bold;margin:0 auto 12px;text-align:center;">✓</div>
          <div style="font-family:Courier New,monospace;font-size:12px;letter-spacing:1.2px;font-weight:bold;color:#f4bd36;">KARNATAKA STATE ELECTION COMMISSION</div>
          <h1 class="title" style="margin:13px 0 8px;font-size:29px;line-height:35px;color:#ffffff;font-weight:800;text-align:center;">OFFICIAL DIGITAL<br>E-VOTE RECEIPT</h1>
          <p style="margin:0;font-size:13px;line-height:20px;color:#b9c5d6;text-align:center;">Karnataka State Legislative Assembly Elections 2026</p>
        </td></tr>
        <!-- Status -->
        <tr><td class="pad" style="padding:24px 32px 8px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eaf8f2;border:1px solid #c8ebdc;border-radius:10px;">
            <tr><td align="center" style="padding:17px 14px;">
              <div style="font-size:14px;line-height:20px;font-weight:bold;color:#087d5a;">&#10003; VOTE MARKED &amp; RECORDED</div>
              <div style="margin-top:5px;font-size:12px;line-height:18px;color:#477567;">Your voting transaction has been successfully completed.</div>
            </td></tr>
          </table>
        </td></tr>
        <!-- Voter details -->
        <tr><td class="pad" style="padding:18px 32px 8px;">
          <h2 style="margin:0 0 12px;font-size:13px;letter-spacing:.7px;color:#53647b;">VOTER &amp; ELECTION INFORMATION</h2>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td class="detail-cell" width="50%" style="width:50%;padding:0 6px 10px 0;vertical-align:top;"><div class="detail-cell-inner" style="background:#f5f7fa;border:1px solid #e4eaf1;border-radius:8px;padding:12px 13px;"><div style="font-size:11px;color:#77869a;margin-bottom:5px;">Voter Full Name</div><div style="font-size:14px;font-weight:bold;color:#1e2b3d;">${voterName}</div></div></td>
              <td class="detail-cell" width="50%" style="width:50%;padding:0 0 10px 6px;vertical-align:top;"><div class="detail-cell-inner" style="background:#f5f7fa;border:1px solid #e4eaf1;border-radius:8px;padding:12px 13px;"><div style="font-size:11px;color:#77869a;margin-bottom:5px;">EPIC Number</div><div style="font-size:14px;font-weight:bold;color:#b0830b;">${epicNo}</div></div></td>
            </tr>
            <tr>
              <td class="detail-cell" width="50%" style="width:50%;padding:0 6px 10px 0;vertical-align:top;"><div class="detail-cell-inner" style="background:#f5f7fa;border:1px solid #e4eaf1;border-radius:8px;padding:12px 13px;"><div style="font-size:11px;color:#77869a;margin-bottom:5px;">Voter ID</div><div style="font-size:14px;font-weight:bold;color:#2766a5;">${vId}</div></div></td>
              <td class="detail-cell" width="50%" style="width:50%;padding:0 0 10px 6px;vertical-align:top;"><div class="detail-cell-inner" style="background:#f5f7fa;border:1px solid #e4eaf1;border-radius:8px;padding:12px 13px;"><div style="font-size:11px;color:#77869a;margin-bottom:5px;">Constituency</div><div style="font-size:14px;font-weight:bold;color:#1e2b3d;">${constituency}</div></div></td>
            </tr>
            <tr>
              <td class="detail-cell" width="50%" style="width:50%;padding:0 6px 10px 0;vertical-align:top;"><div class="detail-cell-inner" style="background:#f5f7fa;border:1px solid #e4eaf1;border-radius:8px;padding:12px 13px;"><div style="font-size:11px;color:#77869a;margin-bottom:5px;">Ward Number</div><div style="font-size:14px;font-weight:bold;color:#087d5a;">${wardNo}</div></div></td>
              <td class="detail-cell" width="50%" style="width:50%;padding:0 0 10px 6px;vertical-align:top;"><div class="detail-cell-inner" style="background:#f5f7fa;border:1px solid #e4eaf1;border-radius:8px;padding:12px 13px;"><div style="font-size:11px;color:#77869a;margin-bottom:5px;">District / State</div><div style="font-size:14px;font-weight:bold;color:#1e2b3d;">${districtState}</div></div></td>
            </tr>
            <tr><td colspan="2" style="padding:0 0 10px;vertical-align:top;"><div style="background:#f5f7fa;border:1px solid #e4eaf1;border-radius:8px;padding:12px 13px;"><div style="font-size:11px;color:#77869a;margin-bottom:5px;">Polling Station / Location</div><div style="font-size:14px;font-weight:bold;color:#1e2b3d;">${pollingStation}</div></div></td></tr>
          </table>
        </td></tr>
        <!-- Blockchain -->
        <tr><td class="pad" style="padding:12px 32px 24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f7f9fc;border:1px solid #e1e8f0;border-radius:10px;">
            <tr><td style="padding:18px 16px;">
              <h2 style="margin:0 0 9px;font-size:13px;letter-spacing:.6px;color:#53647b;">BLOCKCHAIN VERIFICATION</h2>
              <div style="font-size:12px;font-weight:bold;color:#07855f;margin-bottom:15px;">&#9679; Verified &amp; Recorded on Ethereum Blockchain</div>
              <div style="font-size:11px;color:#77869a;margin-bottom:6px;">Transaction Hash</div>
              <div class="hash" style="padding:10px;background:#ffffff;border:1px solid #dce4ee;border-radius:7px;font-family:Courier New,monospace;font-size:11px;line-height:17px;color:#334155;word-break:break-all;">${txHash}</div>
              <div style="margin-top:14px;font-size:11px;color:#77869a;">Issued Date</div><div style="margin-top:4px;font-size:13px;font-weight:bold;color:#253449;">${issuedDate}</div>
            </td></tr>
          </table>
        </td></tr>
        <!-- Footer -->
        <tr><td class="pad" align="center" style="padding:20px 32px;background:#17243a;">
          <div style="font-size:11px;letter-spacing:.6px;font-weight:bold;color:#ffffff;text-align:center;">DIGITAL RECORD &nbsp;|&nbsp; SECURE &nbsp;|&nbsp; VERIFIABLE</div>
          <p style="margin:10px 0 0;font-size:11px;line-height:17px;color:#b9c5d6;text-align:center;">This email confirms that your voting transaction has been recorded in the election system. Keep this receipt for your reference.</p>
          <p style="margin:14px 0 0;font-size:10px;line-height:16px;color:#8797ad;text-align:center;">This is an automatically generated digital receipt. No physical signature is required.</p>
        </td></tr>
      </table>
      <p style="margin:14px 0 0;font-size:10px;color:#8997a9;line-height:16px;text-align:center;">BlockVote Digital Voting System</p>
    </td></tr>
  </table>
</body>
</html>
        `;

        const mailOptions = {
            from: process.env.EMAIL_FROM || `"Voting System" <${process.env.EMAIL_USER}>`,
            to: recipientEmail,
            subject: `Official Digital E-Vote Receipt - ${vId} (${voterName})`,
            html: emailHtml,
            attachments: [
                {
                    filename: `Official_Vote_Receipt_${vId}.pdf`,
                    content: pdfBuffer,
                    contentType: 'application/pdf'
                }
            ]
        };

        const info = await transporter.sendMail(mailOptions);
        console.log(`✅ Official Digital Vote Receipt sent successfully to ${recipientEmail} [MsgId: ${info.messageId}]`);
    } catch (err) {
        console.error('❌ Vote receipt email sending failed:', err.message);
    }
};

module.exports = sendOTPEmail;
module.exports.sendVoteReceiptEmail = sendVoteReceiptEmail;
module.exports.generateReceiptPdf = generateReceiptPdf;
