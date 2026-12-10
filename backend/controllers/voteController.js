const User = require('../models/User');
const Candidate = require('../models/Candidate');
const Booth = require('../models/Booth');
const { castVoteOnChain, hasVotedOnChain, isElectionOpen } = require('../utils/blockchainService');
const { logAction } = require('../middleware/auditLogger');
const { sendVoteReceiptEmail } = require('../utils/sendEmail');

/**
 * Cast a vote for a candidate
 */
const castVote = async (req, res) => {
    const { candidateId } = req.body;
    const { voterId, boothId, id: userId } = req.user;

    if (!candidateId) {
        return res.status(400).json({ success: false, message: 'Candidate ID is required' });
    }

    let lockAcquired = false;

    try {
        // 1. Check if election is active
        const isOpen = await isElectionOpen();
        if (!isOpen) {
            return res.status(403).json({ success: false, message: 'Election is not open' });
        }

        // 2. Validate candidate existence
        const candidate = await Candidate.findOne({ candidateId: candidateId.toUpperCase() });
        if (!candidate) {
            return res.status(404).json({ success: false, message: 'Candidate not found' });
        }

        // 3. Atomically acquire voting lock to prevent concurrent double-vote race conditions
        const user = await User.findOneAndUpdate(
            { _id: userId, hasVoted: false, votingInProgress: { $ne: true } },
            { $set: { votingInProgress: true } },
            { new: true }
        );

        if (!user) {
            const existingUser = await User.findById(userId);
            if (!existingUser) return res.status(404).json({ success: false, message: 'Voter not found' });
            if (existingUser.hasVoted) {
                return res.status(403).json({ success: false, message: 'You have already voted' });
            }
            return res.status(409).json({ success: false, message: 'Vote submission already in progress. Please wait.' });
        }

        lockAcquired = true;

        // 4. Double check blockchain for previous vote
        const alreadyVotedOnChain = await hasVotedOnChain(voterId || user.voterId);
        if (alreadyVotedOnChain) {
            await User.findByIdAndUpdate(userId, { $set: { hasVoted: true, votingInProgress: false } });
            lockAcquired = false;
            return res.status(403).json({ success: false, message: 'Already voted on blockchain' });
        }

        // 5. Submit to Blockchain
        const { txHash } = await castVoteOnChain(
            voterId || user.voterId, 
            candidateId, 
            user.boothId.toString()
        );

        // 6. Update local DB (persist vote flag + clear lock + anonymous candidate tally)
        user.hasVoted = true;
        user.votingInProgress = false;
        user.txHash = txHash;
        await user.save();
        lockAcquired = false;

        const boothKey = user.boothId.toString();
        await Candidate.findOneAndUpdate(
            { candidateId: candidate.candidateId },
            { $inc: { voteCount: 1, [`boothVotes.${boothKey}`]: 1 } }
        );

        // 6b. Send Official Digital Vote Receipt with PDF attachment (runs asynchronously)
        Booth.findById(user.boothId).then(booth => {
            sendVoteReceiptEmail(user, booth, txHash).catch(err => {
                console.error('Async receipt email failed:', err.message);
            });
        }).catch(err => console.error('Failed to fetch booth for receipt:', err.message));

        // 7. Log and Notify (Anonymize audit log for ballot secrecy)
        const crypto = require('crypto');
        const salt = process.env.VOTE_SALT || 'BlockVote2026SaltPepper';
        const voterHash = crypto.createHash('sha256').update((voterId || user.voterId) + salt).digest('hex');

        await logAction('VOTE_CAST', voterHash, 'VOTER', { 
            txHash, 
            boothId: user.boothId, 
            success: true 
        });

        // Emit socket update (io will be imported in server.js)
        const { io } = require('../server');
        if (io) {
            io.emit('vote:update', { boothId: user.boothId });
        }

        return res.status(200).json({ 
            success: true, 
            txHash, 
            message: 'Vote recorded successfully on blockchain' 
        });

    } catch (err) {
        if (lockAcquired) {
            await User.findByIdAndUpdate(userId, { $set: { votingInProgress: false } }).catch(() => {});
        }
        console.error('Vote Casting Error:', err.message);
        const crypto = require('crypto');
        const salt = process.env.VOTE_SALT || 'BlockVote2026SaltPepper';
        const voterHash = crypto.createHash('sha256').update((voterId || req.user?.voterId || 'UNKNOWN') + salt).digest('hex');
        await logAction('VOTE_REJECTED', voterHash, 'VOTER', { 
            success: false, 
            errorMessage: err.message
        });
        return res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Get current voter's status
 */
const getVoteStatus = async (req, res) => {
    try {
        const user = await User.findOne({ voterId: req.user.voterId });
        return res.status(200).json({ 
            success: true,
            hasVoted: user.hasVoted, 
            txHash: user.txHash 
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to fetch status' });
    }
};

module.exports = { castVote, getVoteStatus };
