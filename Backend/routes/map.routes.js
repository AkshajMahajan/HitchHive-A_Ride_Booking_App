const express = require('express');
const { query } = require('express-validator');
const ride = require('../controlers/ride.controlers');
const { authuser } = require('../middlewares/auth.mddlewares');
const wrap = require('../utils/asynchandler');
const validate = require('../utils/validate');

const router = express.Router();
router.use(authuser);

router.get('/search',
    query('q').isString().trim().isLength({ min: 3, max: 100 }).withMessage('Type at least 3 letters'),
    query('lat').optional().isFloat({ min: -90, max: 90 }).toFloat(),
    query('lng').optional().isFloat({ min: -180, max: 180 }).toFloat(),
    validate, wrap(ride.searchPlaces));
router.get('/reverse',
    query('lat').isFloat({ min: -90, max: 90 }).toFloat(),
    query('lng').isFloat({ min: -180, max: 180 }).toFloat(),
    validate, wrap(ride.reversePlace));

module.exports = router;
