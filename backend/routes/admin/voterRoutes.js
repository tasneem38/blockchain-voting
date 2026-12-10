const express = require('express');
const { body } = require('express-validator');
const { getVoters, createVoter, deleteVoter, resetVoter } = require('../../controllers/admin/voterAdminController');
const authMiddleware = require('../../middleware/authMiddleware');
const adminMiddleware = require('../../middleware/adminMiddleware');

const router = express.Router();

router.get('/', authMiddleware, adminMiddleware, getVoters);

router.post('/', 
    authMiddleware, 
    adminMiddleware,
    [
        body('voterId').notEmpty().withMessage('Voter ID is required'),
        body('email').isEmail().withMessage('Valid email is required'),
        body('aadhaarLast4').matches(/^\d{4}$/).withMessage('Last 4 digits of Aadhaar must be 4 digits'),
        body('boothId').notEmpty().withMessage('Booth is required')
    ],
    createVoter
);

router.delete('/:id', authMiddleware, adminMiddleware, deleteVoter);

router.patch('/:id/reset', authMiddleware, adminMiddleware, resetVoter);

module.exports = router;
