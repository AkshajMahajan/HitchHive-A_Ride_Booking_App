const express = require('express');
const { body, param } = require('express-validator');
const ride = require('../controlers/ride.controlers');
const { authuser } = require('../middlewares/auth.mddlewares');
const wrap = require('../utils/asynchandler');
const validate = require('../utils/validate');

const router = express.Router();
router.use(authuser);

const place = (field) => [
    body(`${field}.address`).isString().trim().isLength({ min: 1, max: 300 }).withMessage(`Choose a ${field}`),
    body(`${field}.lat`).isFloat({ min: -90, max: 90 }).withMessage(`Choose a ${field}`).toFloat(),
    body(`${field}.lng`).isFloat({ min: -180, max: 180 }).withMessage(`Choose a ${field}`).toFloat(),
];
const trip = [...place('pickup'), ...place('destination')];
const id = param('id').isMongoId().withMessage('Invalid ride');

router.post('/estimate', trip, validate, wrap(ride.estimate));
router.post('/', trip,
    body('vehicleType').isIn(['car', 'auto', 'bike']).withMessage('Choose a vehicle'),
    validate, wrap(ride.create));
router.get('/current', wrap(ride.currentForUser));
router.get('/history', wrap(ride.historyForUser));
router.post('/:id/cancel', id, validate, wrap(ride.cancelByUser));
router.post('/:id/rate', id,
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1 to 5').toInt(),
    validate, wrap(ride.rate));

module.exports = router;
