const jwt = require('jsonwebtoken');
const usermodel = require('../models/user.model');
const captainmodel = require('../models/captain.model');
const blacklistTokenSchema = require('../models/blacklisttoken.model');
const HttpError = require('../utils/httperror');

const models = { user: usermodel, captain: captainmodel };

// Shared by the HTTP middleware below and by the socket connection
const verifyToken = async (token, role) => {
    if (!token || typeof token !== 'string') {
        throw new HttpError(401, 'Unauthorized: No token provided');
    }

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
        throw new HttpError(401, err.name === 'TokenExpiredError'
            ? 'Unauthorized: Token expired, please log in again'
            : 'Unauthorized: Invalid token');
    }

    if (await blacklistTokenSchema.findOne({ token })) {
        throw new HttpError(401, 'Unauthorized: Token is blacklisted');
    }

    const account = await models[role].findById(decoded._id);
    if (!account) throw new HttpError(401, 'Unauthorized: Account not found');
    return account;
};

const auth = (role) => async (req, res, next) => {
    try {
        const token = req.cookies?.token ||
            (req.headers.authorization && req.headers.authorization.split(' ')[1]);
        req[role] = await verifyToken(token, role);
        next();
    } catch (err) {
        next(err);
    }
};

module.exports.verifyToken = verifyToken;
module.exports.authuser = auth('user');
module.exports.authcaptain = auth('captain');
