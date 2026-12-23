const express = require('express');
const router = express.Router();
const captaincontroller = require('../controlers/captain.controlers');
const {body, param, query} = require('express-validator'); //express-validator is a middleware for validating and sanitizing user input in Express.js. It prevents:Invalid input (e.g., checking if an email is actually an email) Missing fields (e.g., ensuring a password is provided) Security risks (e.g., preventing SQL injection or XSS attacks)
const authmiddleware = require('../middlewares/auth.mddlewares');
const wrap = require('../utils/asynchandler');
const validate = require('../utils/validate');
const ride = require('../controlers/ride.controlers');


router.post('/register', [
    body('email').isEmail().withMessage('Invalid email, must be a valid format'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    body('fullname').custom(value => {
        if (!value || !value.firstname || value.firstname.length < 3) {
            throw new Error('First name should be at least 3 characters long');
        }
        return true;
    }),
    body('vehicle.color').isLength({ min: 3 }).withMessage('Color must be at least 3 characters long'),
    body('vehicle.plate').isLength({ min: 3 }).withMessage('Plate must be at least 3 characters long'),
    body('vehicle.capacity').isInt({ min: 1 }).withMessage('Capacity must be at least 1'),
    body('vehicle.vehicleType').isIn(['car','auto','bike']).withMessage('Invalid vehicle type')
], wrap(captaincontroller.registercaptain));

// 
router.post('/login', [
    body('email').isEmail().withMessage('Invalid email'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long')
], wrap(captaincontroller.logincaptain));

router.get('/profile', authmiddleware.authcaptain, wrap(captaincontroller.getprofile));

router.get('/logout', authmiddleware.authcaptain, wrap(captaincontroller.logoutcaptain));

/* ---------- rides ---------- */

const auth = authmiddleware.authcaptain;
const id = param('id').isMongoId().withMessage('Invalid ride');
const point = [
    body('lat').isFloat({ min: -90, max: 90 }).withMessage('Location is required').toFloat(),
    body('lng').isFloat({ min: -180, max: 180 }).withMessage('Location is required').toFloat(),
];

router.patch('/status', auth,
    body('status').isIn(['active', 'inactive']).withMessage('Invalid status'),
    body('lat').if(body('status').equals('active'))
        .isFloat({ min: -90, max: 90 }).withMessage('Location is required to go online').toFloat(),
    body('lng').if(body('status').equals('active'))
        .isFloat({ min: -180, max: 180 }).withMessage('Location is required to go online').toFloat(),
    validate, wrap(ride.setStatus));
router.patch('/location', auth, point, validate, wrap(ride.setLocation));

router.get('/stats', auth,
    query('since').optional().isISO8601().withMessage('Invalid date'),
    validate, wrap(ride.stats));
router.get('/rides/available', auth, wrap(ride.available));
router.get('/rides/current', auth, wrap(ride.currentForCaptain));
router.get('/rides/history', auth, wrap(ride.historyForCaptain));
router.post('/rides/:id/accept', auth, id, validate, wrap(ride.accept));
router.post('/rides/:id/decline', auth, id, validate, wrap(ride.decline));
router.post('/rides/:id/start', auth, id,
    body('otp').isString().matches(/^\d{4}$/).withMessage('Enter the 4-digit code'),
    validate, wrap(ride.start));
router.post('/rides/:id/complete', auth, id, validate, wrap(ride.complete));
router.post('/rides/:id/cancel', auth, id, validate, wrap(ride.cancelByCaptain));

module.exports = router;
