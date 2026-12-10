const { validationResult } = require('express-validator');
const User = require('../models/User');
const Admin = require('../models/Admin');
const { setOTP, getOTP, deleteOTP, incrementOTPAttempts, getOTPAttempts, resetOTPAttempts, blacklistToken } = require('../config/redis');
const generateOTP = require('../utils/generateOTP');
const sendOTPEmail = require('../utils/sendEmail');
const { generateToken } = require('../utils/generateJWT');
const { logAction } = require('../middleware/auditLogger');

/**
 * Handle Login - Phase 1: Passwordless Voter (Voter ID + Aadhaar Last 4) or Admin (ID + Password)
 */
const login = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array()[0]?.msg || 'Validation error',
            errors: errors.array()
        });
    }

    const { voterId, password, aadhaarLast4, loginType } = req.body;
    const normalizedId = (voterId || '').trim().toUpperCase();

    try {
        let user = null;
        let isAdmin = false;

        if (loginType === 'ADMIN') {
            user = await Admin.findOne({ adminId: normalizedId });
            if (!user) {
                return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
            }
            isAdmin = true;
        } else if (loginType === 'VOTER') {
            user = await User.findOne({ voterId: normalizedId });
            if (!user) {
                return res.status(401).json({ success: false, message: 'Voter ID not found in electoral roll (UIDAI Error 998)' });
            }
        } else {
            // Auto-detect fallback for direct API calls
            user = await User.findOne({ voterId: normalizedId });
            if (!user) {
                user = await Admin.findOne({ adminId: normalizedId });
                if (!user) {
                    return res.status(401).json({ success: false, message: 'Invalid credentials' });
                }
                isAdmin = true;
            }
        }

        if (isAdmin) {
            if (!password) {
                return res.status(400).json({ success: false, message: 'Password is required for Admin login' });
            }
            const isMatch = await user.comparePassword(password);
            if (!isMatch) {
                await logAction('LOGIN_FAILED', normalizedId, 'ADMIN', { success: false, ipAddress: req.ip });
                return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
            }
        } else {
            // Check account lockout (UIDAI-style suspended/locked check)
            if (user.isLocked) {
                if (user.lockedUntil && user.lockedUntil > Date.now()) {
                    return res.status(423).json({
                        success: false,
                        message: `Account locked until ${user.lockedUntil.toLocaleTimeString()}. Try again later.`
                    });
                } else {
                    await user.resetLoginAttempts();
                }
            }

            const cleanLast4 = (aadhaarLast4 || '').trim();
            if (!/^\d{4}$/.test(cleanLast4)) {
                return res.status(400).json({
                    success: false,
                    message: 'Please enter the last 4 digits of your Aadhaar number (UIDAI Error 998)'
                });
            }

            const isAadhaarMatch = cleanLast4 === String(user.aadhaarLast4 || '').trim();
            if (!isAadhaarMatch) {
                await user.incrementLoginAttempts();
                if (user.isLocked) {
                    await logAction('ACCOUNT_LOCKED', normalizedId, 'VOTER', { success: false, ipAddress: req.ip });
                    return res.status(423).json({
                        success: false,
                        message: 'Too many failed Aadhaar verification attempts. Account locked for 30 minutes.'
                    });
                }
                await logAction('LOGIN_FAILED', normalizedId, 'VOTER', { success: false, ipAddress: req.ip });
                return res.status(401).json({
                    success: false,
                    message: 'Voter ID or Aadhaar last 4 digits did not match (UIDAI Error 100)'
                });
            }

            // Prevent already-voted voters from proceeding to OTP phase
            if (user.hasVoted) {
                await logAction('VOTE_REJECTED', normalizedId, 'VOTER', {
                    success: false,
                    ipAddress: req.ip,
                    errorMessage: 'Login blocked: Voter has already voted'
                });
                return res.status(403).json({
                    success: false,
                    alreadyVoted: true,
                    message: 'Voter has already voted. Cannot vote again.'
                });
            }
        }

        // Identity verified, generate OTP
        const otp = generateOTP();
        await resetOTPAttempts(normalizedId);
        await setOTP(normalizedId, otp, 300); // 5 min TTL

        // Send OTP — admin/booth roles print to terminal only; real voter emails get delivered
        const userRole = isAdmin ? (user.role || 'ADMIN') : 'VOTER';
        await sendOTPEmail(user.email, normalizedId, otp, userRole);
        await logAction('OTP_SENT', normalizedId, userRole, { success: true, ipAddress: req.ip });

        return res.status(200).json({ 
            success: true, 
            message: 'OTP sent to registered email', 
            voterId: normalizedId 
        });

    } catch (err) {
        console.error('Login error:', err.message);
        return res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Handle Voter Login - Phase 2: OTP Verification & JWT Issuance
 */
const verifyOTP = async (req, res) => {
    const { voterId, otp } = req.body;
    const normalizedId = (voterId || '').trim().toUpperCase();

    if (!normalizedId || !otp) {
        return res.status(400).json({ success: false, message: 'Voter ID and OTP are required' });
    }

    try {
        let user = await User.findOne({ voterId: normalizedId });
        let isAdmin = false;

        if (!user) {
            user = await Admin.findOne({ adminId: normalizedId });
            if (!user) return res.status(404).json({ success: false, message: 'User not found' });
            isAdmin = true;
        }

        // Check attempts
        const attempts = await getOTPAttempts(normalizedId);
        if (attempts >= 3) {
            await deleteOTP(normalizedId);
            return res.status(429).json({ success: false, message: 'Too many OTP attempts. Please login again.' });
        }

        const storedOtp = await getOTP(normalizedId);
        if (!storedOtp) {
            return res.status(410).json({ success: false, message: 'OTP expired. Please login again.' });
        }

        if (otp !== storedOtp) {
            const currentAttempts = await incrementOTPAttempts(normalizedId);
            await logAction('OTP_FAILED', normalizedId, isAdmin ? 'ADMIN' : 'VOTER', { success: false, ipAddress: req.ip });
            return res.status(401).json({ 
                success: false, 
                message: `Invalid OTP. ${3 - currentAttempts} attempts remaining.` 
            });
        }

        if (!isAdmin && user.hasVoted) {
            return res.status(403).json({ success: false, message: 'You have already voted' });
        }

        // Verification successful
        await deleteOTP(normalizedId);
        await resetOTPAttempts(normalizedId);
        if (!isAdmin) {
            await user.resetLoginAttempts();
        }

        await logAction('LOGIN_SUCCESS', normalizedId, isAdmin ? 'ADMIN' : 'VOTER', { success: true, ipAddress: req.ip });

        if (isAdmin) {
            const token = generateToken({ 
                id: user._id, 
                adminId: user.adminId, 
                role: user.role 
            }, user.role);

            return res.status(200).json({
                success: true,
                token,
                admin: { adminId: user.adminId, role: user.role }
            });
        } else {
            const token = generateToken({ 
                id: user._id, 
                voterId: normalizedId, 
                boothId: user.boothId 
            }, 'VOTER');

            return res.status(200).json({
                success: true,
                token,
                voter: { voterId: normalizedId, boothId: user.boothId, hasVoted: user.hasVoted }
            });
        }

    } catch (err) {
        console.error('OTP Verification error:', err.message);
        return res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

/**
 * Handle Logout - Blacklist token
 */
const logout = async (req, res) => {
    try {
        const { jti, exp } = req.user;
        const now = Math.floor(Date.now() / 1000);
        const ttl = Math.max(0, exp - now);

        await blacklistToken(jti, ttl);
        await logAction('LOGOUT', req.user.voterId || req.user.adminId, req.user.role);

        return res.status(200).json({ success: true, message: 'Logged out successfully' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Logout failed' });
    }
};

/**
 * Resend OTP
 */
const resendOTP = async (req, res) => {
    const { voterId } = req.body;
    const normalizedId = (voterId || '').trim().toUpperCase();
    try {
        let user = await User.findOne({ voterId: normalizedId });
        let isAdmin = false;
        if (!user) {
            user = await Admin.findOne({ adminId: normalizedId });
            if (!user) return res.status(404).json({ success: false, message: 'User not found' });
            isAdmin = true;
        }

        const userRole = isAdmin ? (user.role || 'ADMIN') : 'VOTER';

        await deleteOTP(normalizedId);
        await resetOTPAttempts(normalizedId);

        const otp = generateOTP();
        await setOTP(normalizedId, otp, 300);
        await sendOTPEmail(user.email, normalizedId, otp, userRole);
        await logAction('OTP_SENT', normalizedId, userRole, { success: true, metadata: { type: 'resend' } });

        return res.status(200).json({ success: true, message: 'OTP resent' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Resend failed' });
    }
};

/**
 * Get Current Logged-in User Profile (with Booth & Karnataka Regional Details)
 */
const getMe = async (req, res) => {
    try {
        if (req.user.role === 'ADMIN' || req.user.role === 'SUPER_ADMIN' || req.user.role === 'BOOTH_ADMIN') {
            const admin = await Admin.findById(req.user.id).populate('boothId');
            return res.status(200).json({ success: true, admin });
        }

        const user = await User.findById(req.user.id).populate('boothId');
        if (!user) return res.status(404).json({ success: false, message: 'Voter not found' });

        return res.status(200).json({
            success: true,
            voter: {
                id: user._id,
                voterId: user.voterId,
                fullName: user.fullName || 'Registered Voter',
                epicNumber: user.epicNumber || `KA/01/172/${user.voterId}`,
                aadhaarLast4: user.aadhaarLast4 || 'XXXX',
                email: user.email,
                hasVoted: user.hasVoted,
                txHash: user.txHash,
                booth: user.boothId
            }
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to fetch user profile' });
    }
};

module.exports = { login, verifyOTP, logout, resendOTP, getMe };
